export const GEMINI_STORAGE_KEY = "nido_gemini_config_v1";
export const DEFAULT_GEMINI_MODEL = "gemini-flash-latest";

export interface GeminiModelOption {
  id: string;
  label: string;
  hint: string;
}

export const GEMINI_MODEL_OPTIONS: GeminiModelOption[] = [
  {
    id: "gemini-flash-latest",
    label: "Gemini Flash (Recomendado)",
    hint: "Mejor equilibrio velocidad/precisión en plan gratuito",
  },
  {
    id: "gemini-flash-lite-latest",
    label: "Gemini Flash-Lite (Más rápido)",
    hint: "Ultra rápido y con mayor cuota diaria",
  },
  {
    id: "gemini-2.5-flash",
    label: "Gemini 2.5 Flash",
    hint: "Versión fija estable",
  },
];

export interface GeminiConfig {
  apiKey: string;
  model: string;
}

const SERVER_SNAPSHOT: GeminiConfig = {
  apiKey: "",
  model: DEFAULT_GEMINI_MODEL,
};

let cachedRaw: string | null = null;
let cachedSnapshot: GeminiConfig = SERVER_SNAPSHOT;
const listeners = new Set<() => void>();

function emitConfigChange(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function getGeminiConfig(): GeminiConfig {
  if (typeof window === "undefined") {
    return SERVER_SNAPSHOT;
  }

  try {
    const raw = window.localStorage.getItem(GEMINI_STORAGE_KEY);
    if (raw === cachedRaw) {
      return cachedSnapshot;
    }
    cachedRaw = raw;
    if (!raw) {
      cachedSnapshot = SERVER_SNAPSHOT;
      return cachedSnapshot;
    }
    const parsed = JSON.parse(raw) as Partial<GeminiConfig> | null;
    const apiKey = typeof parsed?.apiKey === "string" ? parsed.apiKey.trim() : "";
    const model =
      typeof parsed?.model === "string" && parsed.model.trim()
        ? parsed.model.trim()
        : DEFAULT_GEMINI_MODEL;

    cachedSnapshot = { apiKey, model };
    return cachedSnapshot;
  } catch {
    return SERVER_SNAPSHOT;
  }
}

export function getGeminiServerSnapshot(): GeminiConfig {
  return SERVER_SNAPSHOT;
}

export function subscribeGeminiConfig(listener: () => void): () => void {
  listeners.add(listener);
  if (typeof window === "undefined") {
    return () => {
      listeners.delete(listener);
    };
  }
  const onStorage = (e: StorageEvent) => {
    if (e.key === GEMINI_STORAGE_KEY || e.key === null) {
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function saveGeminiConfig(config: { apiKey: string; model?: string }): void {
  if (typeof window === "undefined") return;

  const apiKey = config.apiKey.trim();
  const model = config.model?.trim() || DEFAULT_GEMINI_MODEL;

  try {
    const serialized = JSON.stringify({ apiKey, model });
    window.localStorage.setItem(GEMINI_STORAGE_KEY, serialized);
    cachedRaw = serialized;
    cachedSnapshot = { apiKey, model };
    emitConfigChange();
  } catch {
    // Ignorar errores de cuota de almacenamiento
  }
}

export function clearGeminiConfig(): void {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.removeItem(GEMINI_STORAGE_KEY);
    cachedRaw = null;
    cachedSnapshot = SERVER_SNAPSHOT;
    emitConfigChange();
  } catch {
    // Ignorar errores de almacenamiento
  }
}

export function hasGeminiApiKey(): boolean {
  return getGeminiConfig().apiKey.length > 0;
}
