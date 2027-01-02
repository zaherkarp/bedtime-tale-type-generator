/**
 * Finding and loading a baked corpus, in the browser.
 *
 * This is the piece that replaces the API route. The generator used to be a
 * server that held a key and called a model; it is now a corpus in the
 * repository and an assembler in the page. Everything here runs client-side,
 * which is the whole point: a static export has nowhere else to run.
 *
 * Two things it adds over the generated registry:
 *
 * 1. **A fallback within a tale.** Corpora are baked per (tale, age band,
 *    length), and the three that exist are all `6-8` / `medium`. A parent who
 *    picks "3-5" and "short" would otherwise get nothing at all. Falling back
 *    to another variant of the *same tale* gives them the story they asked for
 *    at the wrong size, which is plainly better than an apology — but the caller
 *    is told, because the difference is real and the UI should say so rather
 *    than quietly misrepresent a long story as a short one.
 *
 *    The fallback never crosses tales. Serving Cinderella to someone who asked
 *    for Hansel and Gretel is not a degraded answer, it is the wrong story.
 *
 * 2. **A cache.** A corpus is a few tens of kilobytes and a parent regenerating
 *    "another one, please" would otherwise refetch its chunk each time. The
 *    bundler already dedupes the network request, but the JSON parse is not
 *    free and the promise cache also collapses concurrent loads.
 */

import { BAKED_CORPORA, CORPUS_LOADERS } from "./corpus-registry.ts";
import type { FragmentStore } from "./fragments.ts";
import { storyModeFor, type StoryMode } from "./story-mode.ts";

/** Which corpus answered, and whether it is the one that was asked for. */
export interface CorpusMatch {
  store: FragmentStore;
  /**
   * The registry key this corpus is stored under, `<sourceId>.<ageBand>.<length>`.
   *
   * Callers need it to key anything per corpus — notably the read history in
   * `lib/seen-fragments.ts`, because fragment ids are only unique *within* a
   * corpus and the shipped three share 35 of them.
   */
  key: string;
  /** True when the age band and length are the ones requested. */
  exact: boolean;
}

/** The tale ids that have a corpus, for a UI that wants to show which. */
export const BAKED_SOURCE_IDS: ReadonlySet<string> = new Set(
  BAKED_CORPORA.map((c) => c.sourceId),
);

/** Whether this tale is written in a given story model. */
export function hasMode(sourceId: string, mode: StoryMode): boolean {
  return BAKED_CORPORA.some((c) => c.sourceId === sourceId && c.mode === mode);
}

/** Whether this tale has any corpus at all, at any age band or length. */
export function hasCorpus(sourceId: string): boolean {
  return BAKED_SOURCE_IDS.has(sourceId);
}

/**
 * Pick the corpus to serve for a request.
 *
 * Exact match first. Otherwise any variant of the same tale, preferring the
 * requested length at another age band over the requested age band at another
 * length — length is the more visible difference to a parent mid-bedtime, but
 * age band governs vocabulary, so neither ordering is obviously right and this
 * one is a judgement call worth naming rather than hiding.
 */
export function chooseCorpus(
  sourceId: string,
  ageBand: string,
  length: string,
): { key: string; exact: boolean } | undefined {
  // The story model comes first: a calm telling at the right length is still
  // the wrong kind of story for a ten year old, and an arc is the wrong kind
  // for a four year old. Only a tale with nothing in the wanted model crosses.
  const mode = storyModeFor(ageBand);
  const all = BAKED_CORPORA.filter((c) => c.sourceId === sourceId);
  const inMode = all.filter((c) => c.mode === mode);
  const forSource = inMode.length > 0 ? inMode : all;
  if (forSource.length === 0) return undefined;

  const exact = inMode.find((c) => c.ageBand === ageBand && c.length === length);
  if (exact) return { key: exact.key, exact: true };

  // Arcs are written separately for each older band, so the listener's own band
  // wins there: a 9-12 reader asking for "long" must not be handed the 6-8 one.
  const sameLength = forSource.find((c) => c.length === length);
  const sameAge = forSource.find((c) => c.ageBand === ageBand);
  const nearest = mode === "arc" ? (sameAge ?? sameLength) : (sameLength ?? sameAge);
  if (nearest) return { key: nearest.key, exact: false };

  return { key: forSource[0].key, exact: false };
}

/** Loaded corpora, and in-flight loads, keyed as the registry keys them. */
const cache = new Map<string, Promise<FragmentStore>>();

/**
 * Load the corpus for a request, or undefined when this tale has none.
 *
 * Rejects only if the chunk itself fails to load (an offline parent on a cold
 * cache, say). The caller turns that into a readable message.
 */
export async function loadCorpus(
  sourceId: string,
  ageBand: string,
  length: string,
): Promise<CorpusMatch | undefined> {
  const choice = chooseCorpus(sourceId, ageBand, length);
  if (!choice) return undefined;

  let pending = cache.get(choice.key);
  if (!pending) {
    const loader = CORPUS_LOADERS[choice.key];
    // Unreachable while the registry is generated from the same directory the
    // keys come from, but a stale hand-edit of either file would land here.
    if (!loader) return undefined;
    pending = loader().then((m) => m.default);
    cache.set(choice.key, pending);
    // A failed load must not be remembered as a failure forever: drop it so a
    // retry (the "another one, please" button) can try the network again.
    pending.catch(() => cache.delete(choice.key));
  }

  return { store: await pending, key: choice.key, exact: choice.exact };
}
