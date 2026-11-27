const STORAGE_KEY = "veski:quality";

export function readPreferredQuality(): string | null {
  const saved = localStorage.getItem(STORAGE_KEY);
  return saved !== null && /^\d{3,4}p(\d{2,3})?$/.test(saved) ? saved : null;
}

export function savePreferredQuality(label: string | null): void {
  if (label === null) localStorage.removeItem(STORAGE_KEY);
  else localStorage.setItem(STORAGE_KEY, label);
}
