import { DEFAULT_DESIGN, PRESET_TEMPLATES, type Design, type HistoryItem, type Template } from './design';

const KEY_DESIGN = 'qrstudio.design.v1';
const KEY_TEMPLATES = 'qrstudio.templates.v1';
const KEY_HISTORY = 'qrstudio.history.v1';
const KEY_INSTALL_DISMISSED = 'qrstudio.install.dismissed.v1';

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeSet(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadDesign(): Design {
  const stored = safeParse<Partial<Design> | null>(localStorage.getItem(KEY_DESIGN), null);
  return { ...DEFAULT_DESIGN, ...(stored || {}) };
}

export function saveDesign(design: Design): boolean {
  return safeSet(KEY_DESIGN, design);
}

export function loadTemplates(): Template[] {
  const raw = localStorage.getItem(KEY_TEMPLATES);
  if (raw === null) {
    safeSet(KEY_TEMPLATES, PRESET_TEMPLATES);
    return [...PRESET_TEMPLATES];
  }
  const parsed = safeParse<Template[]>(raw, []);
  if (!Array.isArray(parsed)) return [...PRESET_TEMPLATES];
  return parsed.filter((t) => t && typeof t.id === 'string' && t.design);
}

export function saveTemplates(templates: Template[]): boolean {
  return safeSet(KEY_TEMPLATES, templates);
}

export function loadHistory(): HistoryItem[] {
  const parsed = safeParse<HistoryItem[]>(localStorage.getItem(KEY_HISTORY), []);
  return Array.isArray(parsed) ? parsed.filter((h) => h && h.url) : [];
}

export function saveHistory(history: HistoryItem[]): boolean {
  return safeSet(KEY_HISTORY, history);
}

export function isInstallDismissed(): boolean {
  return localStorage.getItem(KEY_INSTALL_DISMISSED) === '1';
}

export function dismissInstall(): void {
  try {
    localStorage.setItem(KEY_INSTALL_DISMISSED, '1');
  } catch {
    /* ignore */
  }
}
