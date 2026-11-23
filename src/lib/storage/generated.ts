import { z } from "zod";
import { GeneratedPackSchema, type GeneratedPack } from "../generation/schema";
import type { StorageAccess } from "./progress";

export const GENERATED_STORAGE_KEY = "oct.generated.v1";
const schema = z.object({ version: z.literal(1), packs: z.array(GeneratedPackSchema) });
export function readGeneratedPacks(storage: StorageAccess | null): GeneratedPack[] {
  const raw = storage?.getItem(GENERATED_STORAGE_KEY);
  return raw ? schema.parse(JSON.parse(raw)).packs : [];
}

export function saveGeneratedPack(storage: StorageAccess | null, current: GeneratedPack[], pack: GeneratedPack) {
  // Preserve unreadable data and merge other tabs before adding another batch.
  const previous = storage ? readGeneratedPacks(storage) : [];
  const packs = Array.from(new Map([...previous, ...current, GeneratedPackSchema.parse(pack)].map(item => [item.questions[0].id, item])).values());
  if (packs.reduce((count, item) => count + item.questions.length, 0) > 2000) throw new Error("This browser's generated question library is full. Your saved questions have been kept.");
  let warning: string | null = null;
  try {
    if (!storage) throw new Error();
    storage.setItem(GENERATED_STORAGE_KEY, JSON.stringify({ version: 1, packs }));
  } catch { warning = "New questions are available in this tab, but could not be saved to this browser."; }
  return { packs, warning };
}
