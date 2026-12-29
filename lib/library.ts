import type { AgeBand, TaleLength } from "./tale-types";

const LIBRARY_KEY = "btg:library:v1";
export const MAX_TALES = 200;

export interface SavedTale {
  id: string;
  createdAt: number;
  taleTypeId: string;
  taleTypeLabel: string;
  heroName: string;
  ageBand: AgeBand;
  length: TaleLength;
  title: string;
  text: string;
}

function canUseStorage(): boolean {
  return typeof window !== "undefined" && !!window.localStorage;
}

/** Read all saved tales, newest first. Never throws. */
export function loadLibrary(): SavedTale[] {
  if (!canUseStorage()) return [];
  try {
    const raw = window.localStorage.getItem(LIBRARY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isSavedTale);
  } catch {
    return [];
  }
}

function persist(tales: SavedTale[]): SavedTale[] {
  if (canUseStorage()) {
    try {
      window.localStorage.setItem(LIBRARY_KEY, JSON.stringify(tales));
    } catch {
      // Storage full or unavailable — keep the in-memory list.
    }
  }
  return tales;
}

/** Prepend a tale and cap the library, returning the updated list. */
export function saveTale(tale: Omit<SavedTale, "id" | "createdAt">): SavedTale[] {
  const entry: SavedTale = {
    ...tale,
    id:
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.round(Math.random() * 1e9)}`,
    createdAt: Date.now(),
  };
  const next = [entry, ...loadLibrary()].slice(0, MAX_TALES);
  return persist(next);
}

/** Remove a tale by id, returning the updated list. */
export function deleteTale(id: string): SavedTale[] {
  return persist(loadLibrary().filter((t) => t.id !== id));
}

function isSavedTale(value: unknown): value is SavedTale {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    typeof v.createdAt === "number" &&
    typeof v.title === "string" &&
    typeof v.text === "string"
  );
}

/** A deliberately file-only, device-local import format. No story is uploaded. */
export const TALE_PACK_FORMAT = "bedtime-tales-library-v1";
export const MAX_TALE_PACK_BYTES = 1024 * 1024;

type ImportTale = Omit<SavedTale, "id" | "createdAt">;
export type TaleImportResult =
  | { ok: true; added: number; skipped: number; tales: SavedTale[] }
  | { ok: false; reason: string };

function validText(value: unknown, max: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= max;
}

function isImportTale(value: unknown): value is ImportTale {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return validText(v.taleTypeId, 160) && validText(v.taleTypeLabel, 200) &&
    validText(v.heroName, 40) && validText(v.title, 300) && validText(v.text, 100_000) &&
    (v.ageBand === "3-5" || v.ageBand === "6-8" || v.ageBand === "9-12") &&
    (v.length === "short" || v.length === "medium" || v.length === "long");
}

/** Import all new tales in one write; never evict or replace existing entries. */
export function importTalePack(raw: string): TaleImportResult {
  if (new TextEncoder().encode(raw).byteLength > MAX_TALE_PACK_BYTES)
    return { ok: false, reason: "This story file is too large (limit 1 MB)." };

  let parsed: unknown;
  try { parsed = JSON.parse(raw); }
  catch { return { ok: false, reason: "This isn't a valid story file." }; }

  const pack = parsed as { format?: unknown; tales?: unknown } | null;
  if (!pack || pack.format !== TALE_PACK_FORMAT || !Array.isArray(pack.tales) ||
      pack.tales.length === 0 || pack.tales.length > MAX_TALES || !pack.tales.every(isImportTale))
    return { ok: false, reason: `Choose a valid Tales story pack containing 1–${MAX_TALES} stories.` };

  try {
    const storage = typeof window === "undefined" ? null : window.localStorage;
    if (!storage) throw new Error("storage unavailable");
    const previous = storage.getItem(LIBRARY_KEY);
    const existing: unknown = previous === null ? [] : JSON.parse(previous);
    // Unlike the ordinary reader, do not filter corrupt entries: that would
    // silently destroy existing material when writing the merged library.
    if (!Array.isArray(existing) || !existing.every(isSavedTale))
      return { ok: false, reason: "Your current library couldn't be read safely. Nothing was changed." };

    const seen = new Set(existing.map((t) => t.text));
    const ids = new Set(existing.map((t) => t.id));
    const added: SavedTale[] = [];
    const now = Date.now();
    for (const tale of pack.tales as ImportTale[]) {
      if (seen.has(tale.text)) continue;
      seen.add(tale.text);
      let id = `import-${now}-${added.length}`;
      while (ids.has(id)) id += "-";
      ids.add(id);
      // Whitelist fields, not arbitrary data supplied by a JSON file.
      added.push({
        id, createdAt: now, taleTypeId: tale.taleTypeId,
        taleTypeLabel: tale.taleTypeLabel, heroName: tale.heroName,
        ageBand: tale.ageBand, length: tale.length, title: tale.title, text: tale.text,
      });
    }
    if (existing.length + added.length > MAX_TALES)
      return { ok: false, reason: `Your library has room for ${Math.max(0, MAX_TALES - existing.length)} more stories. Nothing was changed.` };

    const tales = [...added, ...existing];
    if (added.length > 0) {
      if (storage.getItem(LIBRARY_KEY) !== previous)
        return { ok: false, reason: "Your library changed during import. Please try again." };
      storage.setItem(LIBRARY_KEY, JSON.stringify(tales));
    }
    return { ok: true, added: added.length, skipped: pack.tales.length - added.length, tales };
  } catch {
    return { ok: false, reason: "Couldn't save to this device. Check storage and try again." };
  }
}
