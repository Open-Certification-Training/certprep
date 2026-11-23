"use client";

import { useEffect, useState } from "react";
import { readGeneratedPacks, saveGeneratedPack } from "../storage/generated";
import type { StorageAccess } from "../storage/progress";
import type { GeneratedPack } from "./schema";

function browserStorage(): StorageAccess | null {
  try { return window.localStorage; } catch { return null; }
}

export function useGenerationLibrary() {
  const [state, setState] = useState<{ ready: boolean; packs: GeneratedPack[]; warning: string | null }>({ ready: false, packs: [], warning: null });
  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => {
      if (controller.signal.aborted) return;
      try { setState({ ready: true, packs: readGeneratedPacks(browserStorage()), warning: null }); }
      catch { setState({ ready: true, packs: [], warning: "Saved generated questions could not be read. The existing data has been kept." }); }
    });
    return () => controller.abort();
  }, []);
  function save(pack: GeneratedPack) {
    const result = saveGeneratedPack(browserStorage(), state.packs, pack);
    setState({ ready: true, ...result });
    return result.packs;
  }
  return { ...state, save };
}
