"use client";

import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { createProgressStore, STORAGE_KEY, type ProgressSnapshot, type ProgressStore } from "@/lib/storage/progress";

const ProgressContext = createContext<{ snapshot: ProgressSnapshot; store: ProgressStore } | null>(null);

export function ProgressProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createProgressStore);
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  useEffect(() => {
    try { store.initialize(window.localStorage); }
    catch { store.initialize(null); }
    const onStorage = (event: StorageEvent) => { if (event.key === STORAGE_KEY || event.key === null) store.refresh(); };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [store]);
  return <ProgressContext.Provider value={{ snapshot, store }}>{children}</ProgressContext.Provider>;
}

export function useProgress() {
  const context = useContext(ProgressContext);
  if (!context) throw new Error("ProgressProvider is required.");
  return context;
}
