/**
 * Turn a form submission into a told story, in the browser.
 *
 * This is the whole generator, and it is about forty lines, because the work
 * was moved rather than removed: the narration plan is in
 * `lib/narration-plan.ts`, the selection engine in `lib/assemble.ts`, and the
 * prose in `data/fragments`. What used to be "POST a brief to a model and
 * stream back tokens" is now "pick a plan, resolve each slot, join the
 * paragraphs" — and that is the one change that makes a GitHub Pages
 * deployment possible at all. See `docs/procedural-assembly-design.md`.
 *
 * Determinism is kept end to end. A telling is a pure function of its seed, and
 * the seed is a hash of the request plus a nonce, so "another one, please"
 * means a new nonce rather than a new random draw. That is what lets a parent
 * be handed the same story twice if they want it.
 */

import { assemble, type Telling } from "./assemble.ts";
import type { FragmentStore } from "./fragments.ts";
import { loadCorpus } from "./corpus-store.ts";
import { findSource, planForSource } from "./corpus-source.ts";
import { deriveSeed, makeRng, tellingSeed } from "./seed.ts";
import { classifySetting } from "./settings.ts";
import { sourceIdOf, type TaleRequest } from "./schema";
import type { AgeBand, TaleLength } from "./tale-types.ts";

/** Why a request could not be told. Each maps to copy in `lib/stream-client.ts`. */
export type TellFailure =
  /** The tale exists in the catalogue but nothing has been baked for it yet. */
  | "unbaked"
  /** The id is in neither registry — a stale deep link, or a hand-typed URL. */
  | "unknown-source"
  /** The corpus chunk could not be fetched, or the corpus has a hole in it. */
  | "load-failed";

export type TellResult =
  | {
      ok: true;
      telling: Telling;
      /** The corpus that answered, so a caller can name its age band and length. */
      served: FragmentStore;
      /** That corpus's registry key, for anything stored per corpus. */
      corpusKey: string;
      /**
       * False when the corpus served is not the requested age band and length.
       * The UI should say so: a "short" story told from the medium corpus is
       * still the right tale, but it is not the length that was asked for.
       */
      exact: boolean;
    }
  | { ok: false; failure: TellFailure };

export interface TellOptions {
  /**
   * Fragment ids to avoid repeating; see `lib/seen-fragments.ts`.
   *
   * A function of the corpus key rather than a plain set, because which corpus
   * answers is not known until the fallback has run, and the history is kept
   * per corpus. Fragment ids are only unique within a corpus.
   */
  used?: ReadonlySet<string> | ((corpusKey: string) => ReadonlySet<string>);
  /**
   * Distinguishes one telling from the next for an otherwise identical request.
   * The regenerate button passes an incrementing value.
   */
  nonce?: string;
}

/** Assemble one telling, or say why not. Never throws for an expected reason. */
export async function tell(
  request: TaleRequest,
  options: TellOptions = {},
): Promise<TellResult> {
  const sourceId = sourceIdOf(request);
  const source = findSource(sourceId);
  if (!source || source.kind !== request.kind) return { ok: false, failure: "unknown-source" };

  const ageBand = request.ageBand as AgeBand;
  const length = request.length as TaleLength;

  let match;
  try {
    match = await loadCorpus(sourceId, ageBand, length);
  } catch {
    return { ok: false, failure: "load-failed" };
  }
  if (!match) return { ok: false, failure: "unbaked" };

  // The corpus that answered, which after a fallback is not necessarily the
  // age band and length the form asked for. Plan against what we actually
  // hold, or the plan plans slots the corpus has no fragments for.
  const served = match.store;
  if (served.sourceId !== sourceId || served.sourceKind !== source.kind) return { ok: false, failure: "load-failed" };
  const settingId = classifySetting(request.setting);

  const seed = tellingSeed({
    heroName: request.heroName,
    sourceId,
    ageBand: served.ageBand as AgeBand,
    length: served.length as TaleLength,
    nonce: options.nonce ?? "",
  });

  try {
    // Plan and prose draw from the same seed under different labels, so one
    // number reproduces the telling and the two sets of decisions stay
    // uncorrelated. See `deriveSeed`.
    const plan = planForSource(
      source,
      served.ageBand as AgeBand,
      served.length as TaleLength,
      makeRng(deriveSeed(seed, "plan")),
      settingId,
      served.mode,
    );
    const telling = assemble({
      plan,
      store: served,
      seed,
      details: {
        heroName: request.heroName,
        companion: request.companions,
        setting: request.setting,
      },
      used:
        typeof options.used === "function" ? options.used(match.key) : options.used,
    });
    return { ok: true, telling, served, corpusKey: match.key, exact: match.exact };
  } catch {
    // `assemble` throws when a required slot has no fragments — a hole in the
    // bake. CI runs the same path over every corpus (`npm run fragments:audit`),
    // so this should be unreachable in a shipped build; if it is reached, the
    // honest thing is to say the story could not be told rather than hand a
    // child a half story.
    return { ok: false, failure: "load-failed" };
  }
}
