export function applyDarkMode(enabled: boolean): void {
  if (typeof document === "undefined") {
    return;
  }
  document.documentElement.classList.toggle("dark", enabled);
}

export function readDarkModeFromStorage(storageKey: string): boolean {
  if (typeof window === "undefined") {
    return false;
  }

  try {
    const stored = localStorage.getItem(storageKey);
    if (!stored) {
      return false;
    }
    const parsed = JSON.parse(stored) as { darkMode?: boolean };
    return Boolean(parsed.darkMode);
  } catch {
    return false;
  }
}
