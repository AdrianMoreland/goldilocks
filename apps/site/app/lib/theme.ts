import { useEffect, useState } from "react";

export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "mg-theme";

/**
 * Runs inline in <head> before the page paints: a saved choice wins, otherwise the system preference.
 * Storage can be blocked (private mode, strict settings), so it is read inside try/catch.
 */
export const THEME_INIT_SCRIPT = `(function(){var t=null;try{t=localStorage.getItem("${THEME_STORAGE_KEY}")}catch(e){}var d=t?t==="dark":window.matchMedia("(prefers-color-scheme: dark)").matches;document.documentElement.classList.toggle("dark",d)})()`;

export function readSavedTheme(storage?: Pick<Storage, "getItem">): Theme | null {
  try {
    const value = (storage ?? window.localStorage).getItem(THEME_STORAGE_KEY);
    return value === "dark" || value === "light" ? value : null;
  } catch {
    return null;
  }
}

export function saveTheme(theme: Theme, storage?: Pick<Storage, "setItem">): void {
  try {
    (storage ?? window.localStorage).setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Storage blocked: the choice still applies to this page view.
  }
}

/** The current theme, read from <html> after hydration (the inline script has already applied it), and a setter. */
export function useTheme(): [Theme, (theme: Theme) => void] {
  const [theme, setThemeState] = useState<Theme>("light");
  useEffect(() => {
    setThemeState(document.documentElement.classList.contains("dark") ? "dark" : "light");
  }, []);
  const setTheme = (next: Theme) => {
    document.documentElement.classList.toggle("dark", next === "dark");
    saveTheme(next);
    setThemeState(next);
  };
  return [theme, setTheme];
}
