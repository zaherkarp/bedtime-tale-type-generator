/**
 * A fingerprint of the registry a corpus was baked from, so CI can tell when
 * the two have drifted apart.
 *
 * ## The hole this fills
 *
 * The bake runs off CI — on a maintainer's machine, with their own key — and
 * commits its output, exactly as `catalogue:build` and `motifs:build` already
 * do. CI then verifies the committed artefact. That arrangement is only
 * trustworthy if CI can notice when the artefact has gone stale, and until now
 * it could not.
 *
 * Rewriting Cinderella's second beat from "A gentle magical helper appears and
 * offers a shimmering gift" to "A talking fox arrives with a riddle and three
 * brass keys" left the whole suite green: 12/12 slots covered, 51 fragments, no
 * dead ones, distinctness unchanged, 281 tests passing. Slot ids are positional
 * (`spine:0`..`spine:4`), so coverage still lined up while every `spine:1`
 * paragraph was about a magical helper that the registry no longer mentions.
 *
 * ## Per-part digests, not one hash
 *
 * The fingerprint is a digest per input rather than a single opaque hash, so a
 * mismatch can say *what* moved — "beats changed", "age guidance changed" —
 * instead of "fingerprint mismatch". A maintainer who has just edited a tone
 * string should not have to diff a registry by hand to find out why CI is red.
 *
 * ## Why not SHA-256
 *
 * This module lives in `lib/` and must stay safe for anything in the client
 * import graph to reach, so it does not import `node:crypto`. Two FNV-1a passes
 * under different salts give 64 bits, which is far more than drift detection
 * needs: the failure mode of a collision is missing one registry edit, not a
 * forgery, and nothing here is a security boundary.
 */

import { hashSeed } from "./seed.ts";
import { getAgeBand } from "./age-bands.ts";
import { getLength, type StoryFamily } from "./length.ts";
import { SETTING_IDS } from "./settings.ts";
import type { AgeBand, TaleLength, TaleType } from "./tale-types.ts";
import type { Fable } from "./fables.ts";
import type { WoodlandAdventure } from "./woodland-adventures.ts";
import { ARC_STEPS, type StoryArc } from "./story-arcs.ts";

/**
 * Bumped when the set of inputs or the digest function changes, so a format
 * change reads as "rebake needed" rather than as registry drift.
 */
export const FINGERPRINT_ALGORITHM = 1;

export interface CorpusFingerprint {
  algorithm: number;
  /** Digest per named input. A mismatch names the parts that differ. */
  parts: Readonly<Record<string, string>>;
}

/** 64 bits as 16 hex characters. See the module note on why not SHA-256. */
function digest(text: string): string {
  const a = hashSeed(text);
  // A second pass over salted input, so the two halves are independent rather
  // than two views of the same 32-bit state.
  const b = hashSeed(`\u0001fingerprint\u0001${text}`);
  return a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0");
}

/** Join a list so that reordering it changes the digest. Order is meaningful. */
function ordered(items: readonly string[]): string {
  return items.map((s, i) => `${i}\u0000${s}`).join("\u0001");
}

/** Join a list so that reordering it does not. Membership is what matters. */
function unordered(items: readonly string[]): string {
  return [...items].sort().join("\u0001");
}

/**
 * The inputs every bake consumes regardless of family.
 *
 * `audience` covers the age guidance verbatim, because that text goes into the
 * prompt and a reworded safety rule is exactly the kind of change that should
 * invalidate prose written before it. `length` covers the target word count,
 * which sets each paragraph's size. `settings` covers the place vocabulary: add
 * a setting and every existing corpus is missing a group for it.
 */
function sharedParts(
  ageBand: AgeBand,
  length: TaleLength,
  family: StoryFamily,
  castKeys: readonly string[],
): Record<string, string> {
  return {
    audience: digest(`${ageBand}\u0001${getAgeBand(ageBand).guidance}`),
    length: digest(
      `${family}\u0001${length}\u0001${getLength(length, family).targetWords}`,
    ),
    settings: digest(unordered(SETTING_IDS)),
    // The reviewed cast file. Prose says {{helper}} and {{gift}}; removing a key
    // leaves those placeholders unresolvable, which the audit would catch, but
    // renaming the cast's *contents* is a silent change this catches instead.
    cast: digest(unordered(castKeys)),
  };
}

/** The fingerprint for an ATU corpus. */
export function fingerprintAtu(input: {
  taleType: TaleType;
  ageBand: AgeBand;
  length: TaleLength;
  castKeys: readonly string[];
}): CorpusFingerprint {
  const { taleType } = input;
  return {
    algorithm: FINGERPRINT_ALGORITHM,
    parts: {
      ...sharedParts(input.ageBand, input.length, "folktale", input.castKeys),
      identity: digest(
        ordered([taleType.id, taleType.label, taleType.atuNumber, taleType.category]),
      ),
      // The spine. Ordered, because slot ids are positional: swap two beats and
      // every spine fragment is now attached to the wrong one.
      beats: digest(ordered(taleType.beats)),
      tone: digest(taleType.tone),
      // Foregrounded by the plan as `element` tags, so these decide which
      // element-specific groups are reachable at all.
      elements: digest(unordered(taleType.signatureElements)),
    },
  };
}

/** The fingerprint for a fable corpus. */
export function fingerprintFable(input: {
  fable: Fable;
  ageBand: AgeBand;
  length: TaleLength;
  castKeys: readonly string[];
}): CorpusFingerprint {
  const { fable } = input;
  return {
    algorithm: FINGERPRINT_ALGORITHM,
    parts: {
      ...sharedParts(input.ageBand, input.length, "fable", input.castKeys),
      identity: digest(ordered([fable.id, fable.title, fable.tradition])),
      // `lib/fables.ts` documents coreBeats as the causal spine that plays once;
      // the expansion beats are named slots, so their text is in the slot ids
      // and a reworded one orphans its pool.
      beats: digest(ordered(fable.coreBeats)),
      expansions: digest(ordered(fable.expansionBeats ?? [])),
      themes: digest(unordered(fable.themes)),
    },
  };
}

/** An arc corpus: who the hero is, all eight beats, and the safety decisions. */
export function fingerprintArc(input: {
  arc: StoryArc;
  ageBand: AgeBand;
  length: TaleLength;
}): CorpusFingerprint {
  const { arc } = input;
  return {
    algorithm: FINGERPRINT_ALGORITHM,
    parts: {
      audience: digest(input.ageBand),
      length: digest(`arc\u0001${input.length}\u0001${getLength(input.length, "arc").targetWords}`),
      identity: digest(ordered([arc.sourceId, arc.title, arc.protagonist])),
      beats: digest(ordered(ARC_STEPS.map((step) => arc.beats[step]))),
      safety: digest(ordered(arc.safetyNotes)),
    },
  };
}

/** Original adventure source contract: both fixed plot and safety notes matter. */
export function fingerprintWoodlandAdventure(input: {
  adventure: WoodlandAdventure;
  ageBand: AgeBand;
  length: TaleLength;
  castKeys: readonly string[];
}): CorpusFingerprint {
  const { adventure } = input;
  return {
    algorithm: FINGERPRINT_ALGORITHM,
    parts: {
      ...sharedParts(input.ageBand, input.length, "woodland-adventure", input.castKeys),
      identity: digest(ordered([adventure.id, adventure.title, adventure.setup, adventure.protagonist])),
      beats: digest(ordered(adventure.coreBeats)),
      expansions: digest(ordered(adventure.expansionBeats)),
      themes: digest(ordered(adventure.themes)),
      adaptation: digest(ordered(adventure.adaptationNotes)),
    },
  };
}

/**
 * Which named parts differ, for the message a failing check prints.
 *
 * An absent or older-algorithm fingerprint is reported as such rather than as a
 * list of changed parts, because the two mean different things to whoever has to
 * act: one needs a stamp, the other needs a rebake.
 */
export type FingerprintComparison =
  | { kind: "match" }
  | { kind: "missing" }
  | { kind: "algorithm"; found: number; expected: number }
  | { kind: "drift"; changed: string[] };

export function compareFingerprint(
  found: CorpusFingerprint | undefined,
  expected: CorpusFingerprint,
): FingerprintComparison {
  if (!found) return { kind: "missing" };
  if (found.algorithm !== expected.algorithm) {
    return { kind: "algorithm", found: found.algorithm, expected: expected.algorithm };
  }

  const names = [...new Set([...Object.keys(found.parts), ...Object.keys(expected.parts)])];
  const changed = names.filter((n) => found.parts[n] !== expected.parts[n]).sort();
  return changed.length === 0 ? { kind: "match" } : { kind: "drift", changed };
}
