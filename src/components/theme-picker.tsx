"use client";

import { useSyncExternalStore } from "react";

const choices = ["light", "dark", "system"] as const;
type Theme = typeof choices[number];
const key = "certprep.theme";

function currentTheme(): Theme {
  const value = document.documentElement.dataset.theme;
  return value === "light" || value === "dark" ? value : "system";
}

function subscribe(notify: () => void) {
  function restore(event: StorageEvent) {
    if (event.key !== key && event.key !== null) return;
    const value = event.newValue;
    document.documentElement.dataset.theme = value === "light" || value === "dark" ? value : "system";
    notify();
  }
  window.addEventListener("certprep-theme-change", notify);
  window.addEventListener("storage", restore);
  return () => {
    window.removeEventListener("certprep-theme-change", notify);
    window.removeEventListener("storage", restore);
  };
}

function selectTheme(value: Theme) {
  document.documentElement.dataset.theme = value;
  try {
    if (value === "system") localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch { /* The selection still applies to this tab. */ }
  window.dispatchEvent(new Event("certprep-theme-change"));
}

export function ThemePicker() {
  const current = useSyncExternalStore(subscribe, currentTheme, () => "system");
  return (
    <fieldset className="segmented theme-picker">
      <legend className="sr-only">Color theme</legend>
      {choices.map(value => (
        <label key={value} title={`Use ${value} theme`}>
          <input className="sr-only" type="radio" name="theme" checked={current === value} onChange={() => selectTheme(value)} />
          <span className="segmented-item">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              {value === "light" && <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" /></>}
              {value === "dark" && <path d="M20.5 14a8.8 8.8 0 0 1-10.5-10.5A9 9 0 1 0 20.5 14Z" />}
              {value === "system" && <><rect x="3" y="4" width="18" height="13" rx="2" /><path d="M8 21h8m-4-4v4" /></>}
            </svg>
            <span className="theme-name">{value[0].toUpperCase() + value.slice(1)}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
