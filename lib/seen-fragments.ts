/**
 * Which paragraphs this device has read recently.
 *
 * `assemble` takes a `used` set and prefers anything outside it — Ink's cycle
 * rather than a shuffle, as `lib/assemble.ts` explains. That mechanism is the
 * difference between a corpus that feels deep and one that repeats on night
 * three, and it needs somewhere to remember what it has already shown. On a
 * static site there is no account and no server, so the memory is the device's.
 *
 * Deliberately a flat list of fragment ids with a cap, not a per-tale history:
 * the set is passed to one assembly at a time and the ids are already unique
 * across corpora (`<slot>#<group><n>` within a corpus, and a corpus is only ever
 * assembled against its own ids). Capping by count keeps the deck from becoming
 * so large that every fragment is "used" and the preference stops meaning
 * anything.
 */

const KEY = "btg:seen-fragments:v1";

/**
 * How many ids to remember.
 *
 * A telling is 11-13 paragraphs, so this is roughly the last twenty readings.
 * Large enough that a parent reading nightly works through the pool; small
 * enough that it eventually forgets, which matters because a corpus with three
 * variants per slot would otherwise mark every paragraph used and leave the
 * deck draw with nothing to prefer.
 */
const MAX_IDS = 250;

function canUseStorage(): boolean {
  return typeof window !== "undefined" && !!window.localStorage;
}

/** The fragment ids seen recently, newest last. Never throws. */
export function loadSeenFragments(): Set<string> {
  if (!canUseStorage()) return new Set();
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((id): id is string => typeof id === "string"));
  } catch {
    return new Set();
  }
}

/** Record the fragments a telling used, dropping the oldest past the cap. */
export function recordSeenFragments(ids: readonly string[]): void {
  if (!canUseStorage() || ids.length === 0) return;
  try {
    const raw = window.localStorage.getItem(KEY);
    const previous: unknown = raw ? JSON.parse(raw) : [];
    const before = Array.isArray(previous)
      ? previous.filter((id): id is string => typeof id === "string")
      : [];
    // New ids last, de-duplicated with the newest occurrence winning, then
    // trimmed from the front so the oldest are the ones forgotten.
    const merged = [...before.filter((id) => !ids.includes(id)), ...ids];
    const trimmed = merged.slice(Math.max(0, merged.length - MAX_IDS));
    window.localStorage.setItem(KEY, JSON.stringify(trimmed));
  } catch {
    // Storage full, disabled, or a private window. The deck draw degrades to a
    // shuffle, which is the behaviour before this file existed.
  }
}

/** Forget everything, so the next telling draws from the full pool. */
export function clearSeenFragments(): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing to do; the cap will expire the ids anyway.
  }
}
