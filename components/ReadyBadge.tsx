import { hasCorpus } from "@/lib/corpus-store";

/**
 * Says whether a tale can actually be told tonight.
 *
 * ## Why this exists
 *
 * The catalogue and the corpus are two different things, and until this
 * component existed the interface conflated them. `lib/atu-index.ts` lists 208
 * tale types because that is how many gentle types the Aarne–Thompson–Uther
 * index yields after screening; `data/fragments` holds three baked corpora
 * because baking one is a deliberate, reviewed act. Every picker rendered all
 * 208 identically, so 205 of them were dead ends that announced themselves only
 * after a parent had chosen a tale, typed a child's name, picked a setting and
 * pressed Generate. That is the most expensive possible place to put a failure
 * and the least excusable: the information needed to prevent it
 * (`BAKED_SOURCE_IDS`) was already synchronous, already derived from the
 * generated registry, and already imported one module away.
 *
 * ## Why marking rather than hiding
 *
 * The honest options were to hide unbaked tales or to label them, and labelling
 * wins for two reasons. The catalogue is also the roadmap — it is the list of
 * what this engine is for, and cutting it to three entries would misrepresent
 * the project as much as the old badge misrepresented it. And a parent who taps
 * an unbaked tale learns something true about the thing they are using, which
 * is better than a catalogue that quietly shrinks.
 *
 * ## Why it is not a prop
 *
 * Readiness is a fact about the build, not about the caller, so each component
 * asks `hasCorpus` directly rather than threading a boolean down from the page.
 * `BAKED_SOURCE_IDS` is a `Set` built from `lib/corpus-registry.ts` at module
 * load, so the lookup is free and needs no effect, no await and no client
 * boundary — this file deliberately carries no `"use client"` directive so it
 * works in either kind of component.
 */

/** True when `sourceId` has a baked corpus and can be told offline, right now. */
export function isReady(sourceId: string): boolean {
  return hasCorpus(sourceId);
}

/**
 * Sort a list so tellable entries come first, preserving the existing order
 * within each group.
 *
 * Stability matters more than it looks. Both catalogues are already ordered by
 * editorial judgement — the featured twelve are a curated opening hand, and the
 * fables are grouped by tradition — so readiness is applied as a partition on
 * top of that order, never as a re-sort that would scramble it. `Array.prototype
 * .sort` is specified as stable, so comparing only the readiness bit is enough.
 */
export function readyFirst<T>(items: readonly T[], idOf: (item: T) => string): T[] {
  return [...items].sort(
    (a, b) => Number(isReady(idOf(b))) - Number(isReady(idOf(a))),
  );
}

/**
 * The badge itself.
 *
 * Two states, both stated positively enough for a bedtime interface. "Ready
 * tonight" is the promise that matters to a parent: the prose is in the bundle,
 * so it works on a plane and in a basement. "Not written yet" is the truth
 * about the other one, phrased as incompleteness in the project rather than as
 * an error by the person tapping it.
 */
export default function ReadyBadge({ sourceId }: { sourceId: string }) {
  const ready = isReady(sourceId);

  return ready ? (
    <span
      data-testid={`ready-${sourceId}`}
      data-ready="true"
      className="rounded-full bg-amber/15 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-amber"
      title="Ready tonight — the prose for this tale is already in the app, so it works offline."
    >
      ✶ Ready tonight
    </span>
  ) : (
    <span
      data-testid={`ready-${sourceId}`}
      data-ready="false"
      className="rounded-full bg-white/5 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-muted"
      title="Not written yet — this tale type is in the folklore index, but its bedtime prose has not been baked into the app."
    >
      Not written yet
    </span>
  );
}
