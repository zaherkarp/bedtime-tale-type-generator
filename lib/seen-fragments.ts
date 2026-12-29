/**
 * Which paragraphs this device has read recently, per tale and per slot.
 *
 * `assemble` takes a `used` set and prefers anything outside it — Ink's cycle
 * rather than a shuffle, as `lib/assemble.ts` explains. That mechanism is the
 * difference between a corpus that feels deep and one that repeats on night
 * three, and it needs somewhere to remember what it has already shown. On a
 * static site there is no account and no server, so the memory is the device's.
 *
 * ## Why the shape is per tale, per slot
 *
 * The first version of this file kept one flat list of fragment ids capped at a
 * count, and justified it by claiming the ids were unique across corpora. They
 * are not, and not by a small margin: the three shipped corpora hold 149
 * fragments between them but only **65 distinct ids**, because the ids are
 * `<slot>#<group><n>` and the slots are shared vocabulary. Cinderella and The
 * Gingerbread Man share 49 of 51. Reading one therefore marked most of the
 * other as already seen. Hence the per-corpus key.
 *
 * The cap had a second bug behind the first. Deduplicating before trimming
 * meant the list converged on those 65 ids and never reached a cap of 250, so
 * nothing ever expired. After a few readings every candidate in a slot was
 * "used", `assemble` fell back to an unrestricted draw over the whole pool, and
 * the cycle never restarted — the exact repetition this file exists to prevent,
 * arriving later and silently.
 *
 * So the unit of memory is the slot, which is what a cycle is actually over.
 * Each slot remembers at most `poolSize - 1` of its own recent choices, where
 * `poolSize` is how many fragments were eligible for it — reported by
 * `assemble` in `Choice`, so it costs nothing to know. That bound is the point:
 * it guarantees at least one unseen option remains in every slot on every
 * telling, so the deck always cycles and never silently degrades to a shuffle.
 */

const KEY = "btg:seen-fragments:v2";

/**
 * How many tales to remember at once.
 *
 * The catalogue is large and the corpus set is meant to grow, so this is a
 * bound on storage rather than on behaviour: a family reading more than this
 * many different tales in rotation loses the oldest tale's history, not any
 * tale's correctness.
 */
const MAX_CORPORA = 25;

/** Per slot, the fragment ids most recently shown, newest last. */
type SlotHistory = Record<string, string[]>;

interface Stored {
  /** Keyed by corpus key (`<sourceId>.<ageBand>.<length>`). */
  corpora: Record<string, SlotHistory>;
  /** Corpus keys by recency, newest last, so the oldest can be dropped. */
  order: string[];
}

/** One slot's outcome in a telling. Matches `Choice` in `lib/assemble.ts`. */
export interface SeenChoice {
  slotId: string;
  fragmentId: string;
  /** How many fragments were eligible for this slot. Bounds what is kept. */
  poolSize: number;
}

const EMPTY: Stored = { corpora: {}, order: [] };

/**
 * Read storage, or give back an empty history.
 *
 * Every access to `window.localStorage` is inside the `try`, including the
 * existence check. Reading the getter itself throws `SecurityError` in a
 * browser configured to block site data, and this function is called on the
 * path that tells a story — so letting that escape would make bedtime depend on
 * a storage permission. A reader with storage off simply gets no history.
 */
function read(): Stored {
  try {
    if (typeof window === "undefined") return EMPTY;
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return EMPTY;
    const { corpora, order } = parsed as Partial<Stored>;
    if (typeof corpora !== "object" || corpora === null) return EMPTY;
    return {
      corpora: corpora as Record<string, SlotHistory>,
      order: Array.isArray(order)
        ? order.filter((k): k is string => typeof k === "string")
        : Object.keys(corpora),
    };
  } catch {
    return EMPTY;
  }
}

function write(next: Stored): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage full, disabled, or a private window. The deck draw degrades to a
    // shuffle, which is the behaviour before this file existed.
  }
}

/** The fragment ids seen recently for one corpus. Never throws. */
export function loadSeenFragments(corpusKey: string): Set<string> {
  const slots = read().corpora[corpusKey];
  if (!slots) return new Set();
  const seen = new Set<string>();
  for (const ids of Object.values(slots)) {
    if (Array.isArray(ids)) for (const id of ids) seen.add(id);
  }
  return seen;
}

/**
 * Record what a telling used, keeping each slot's history short enough that the
 * slot always has an unseen option left.
 */
export function recordSeenFragments(
  corpusKey: string,
  choices: readonly SeenChoice[],
): void {
  if (choices.length === 0) return;

  const stored = read();
  const slots: SlotHistory = { ...(stored.corpora[corpusKey] ?? {}) };

  for (const { slotId, fragmentId, poolSize } of choices) {
    const previous = Array.isArray(slots[slotId]) ? slots[slotId] : [];
    // Newest last, and a repeat moves to the back rather than being counted
    // twice, so "recently shown" stays ordered by when it was last shown.
    const merged = [...previous.filter((id) => id !== fragmentId), fragmentId];
    // The bound that makes this a cycle: never remember every option, or the
    // next telling has nothing unseen to prefer and falls back to a shuffle.
    const keep = Math.max(0, (poolSize || merged.length) - 1);
    slots[slotId] = merged.slice(Math.max(0, merged.length - keep));
  }

  const order = [...stored.order.filter((k) => k !== corpusKey), corpusKey];
  const corpora = { ...stored.corpora, [corpusKey]: slots };

  // Drop the least recently read tales past the cap.
  for (const stale of order.slice(0, Math.max(0, order.length - MAX_CORPORA))) {
    delete corpora[stale];
  }

  write({
    corpora,
    order: order.slice(Math.max(0, order.length - MAX_CORPORA)),
  });
}

/** Forget everything, so the next telling draws from the full pool. */
export function clearSeenFragments(): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing to do.
  }
}
