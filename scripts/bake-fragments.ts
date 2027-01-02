/**
 * Generate a fragment corpus at build time.
 *
 * This is the step with no precedent, and it is worth being plain about why. In
 * every piece of prior art this engine is built from — Improv in *Voyageur*,
 * *The Annals of the Parrigues*, Ink's shuffles, Valve's dialog database — a
 * person wrote the fragments, and wrote them already knowing they were writing
 * interchangeable pieces. Bruno Dias describes that as a distinctly different
 * activity from writing static prose. Asking a model to do it to a tag contract
 * is the unproven half of the architecture, so the prompt below is the real
 * deliverable of this file: it has to demand explicitly what a human fragment
 * author knows implicitly.
 *
 * Three rules the prompt insists on, each of which exists because breaking it
 * produces a specific visible seam:
 *
 * 1. **Interchangeable with its siblings.** Every variant must be able to follow
 *    any variant of the previous beat. A variant that assumes the previous
 *    paragraph mentioned a cat is unusable in the two-thirds of tellings where
 *    it did not.
 * 2. **Invent nothing beyond the declared binds.** Concrete objects — the
 *    helper, the gift, the token — come from `binds` so that every paragraph
 *    agrees about them. A variant that invents its own helper contradicts the
 *    one the telling already chose.
 * 3. **Hand off a state the next beat can pick up.** The spine is fixed, so each
 *    paragraph has to end somewhere the next beat can begin, whichever variant
 *    of it runs.
 *
 * ## What this script does not generate
 *
 * Bind bundles. They are the tale's cast of concrete objects, there are only a
 * handful per tale, and they need the same human review that `lib/fables.ts`
 * already insists on for adaptation decisions: "make it child-friendly" hands
 * the whole judgement to the model on every request, and naming the objects in a
 * reviewed file makes the judgement checkable in a pull request. So bundles live
 * in `data/fragments/<id>.binds.json`, hand-authored, and this script reads them
 * and tells the model which keys it may use.
 *
 * Usage:
 *   npm run fragments:bake -- --id cinderella --age 6-8 --length medium --variants 6
 *   npm run fragments:bake -- --id cinderella --age 6-8 --length medium --dry-run
 *
 * Re-bake one slot of a corpus that already exists, leaving every other slot
 * byte-for-byte as it was:
 *   npm run fragments:bake -- --id cinderella --slot place --force
 *
 * `--slot` exists because the slots are independent by construction, so there
 * is no reason for a fix to one of them to cost a regeneration of all eighteen
 * and to churn prose that was already reviewed. It is also the cheap way to
 * apply a prompt change: the place prompt below was rewritten once, and
 * re-baking `place` alone carried the fix into every shipped corpus for seven
 * calls each instead of eighteen.
 *
 * Needs ANTHROPIC_API_KEY, or an `ant auth login` profile, except with --dry-run.
 */

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { z } from "zod";
import { getAgeBand } from "../lib/age-bands.ts";
import type { FragmentGroup, FragmentStore, SlotFragments } from "../lib/fragments.ts";
import { getLength } from "../lib/length.ts";
import { compareFingerprint } from "../lib/fingerprint.ts";
import { slotSpace, slotTag } from "../lib/narration-plan.ts";
import { SETTING_IDS, type SettingId } from "../lib/settings.ts";
import {
  fingerprintForSource,
  intentForSlot,
  planForSource,
  sourceBriefing,
  sourceExpansions,
  requireSource,
  sourceSpine,
} from "../lib/corpus-source.ts";
import { DIR, castKeys, readBinds, readCorpus } from "./corpus-files.ts";
import { makeRng } from "../lib/seed.ts";
import type { AgeBand, TaleLength } from "../lib/tale-types.ts";

/**
 * The model that writes the fragments.
 *
 * Deliberately not the `claude-opus-4-8` that `app/api/tale/route.ts` uses for
 * live storytelling: that choice was made for latency on a request a child is
 * waiting through, and nothing is waiting here. A bake runs in CI, once, for
 * prose that will be read hundreds of times, so it should use the most capable
 * model available rather than the fastest acceptable one.
 */
const MODEL = "claude-opus-5-5";

/**
 * How to say each setting id in a sentence.
 *
 * The ids are identifiers, not English: interpolating them directly produced
 * "Write the indoor at dusk" in the previous version of the place prompt. Two
 * forms are needed because the prompt both names the place ("do not put a
 * garden into the story") and locates the tale in it ("happening in a garden"),
 * and "indoors" is a locative with no article while "the sea" is the reverse.
 *
 * `"other"` is absent on purpose: the parent typed words this app has no
 * imagery for, so the prompt's `other` branch never names a place at all.
 */
const SETTING_ENGLISH: Record<Exclude<SettingId, "other">, { noun: string; locative: string }> = {
  indoor: { noun: "an indoor room", locative: "indoors" },
  garden: { noun: "a garden", locative: "in a garden" },
  forest: { noun: "a forest", locative: "in a forest" },
  meadow: { noun: "a meadow", locative: "in a meadow" },
  sea: { noun: "the sea", locative: "by the sea" },
  snow: { noun: "snow", locative: "out in the snow" },
};

/** One generated paragraph and the keys it leans on. */
const fragmentSchema = z.object({
  text: z
    .string()
    .describe("One paragraph of bedtime prose, using {{placeholder}} slots only."),
});

const batchSchema = z.object({
  variants: z
    .array(fragmentSchema)
    .describe("Interchangeable paragraphs for this one slot."),
});

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
const flag = (name: string) => process.argv.includes(`--${name}`);

const id = arg("id", "cinderella");
const ageBand = arg("age", "6-8") as AgeBand;
const length = arg("length", "medium") as TaleLength;
const variants = Number(arg("variants", "6"));
const dryRun = flag("dry-run");
/**
 * Re-bake a single slot and merge it into the corpus on disk, instead of
 * generating the whole thing. Empty string means "every slot", the original
 * behaviour. Validated against the real slot space further down, once the
 * source is resolved, so a typo fails before a single token is spent.
 */
const onlySlot = arg("slot", "");

const source = requireSource(id);
if (source.kind === "woodland-adventure") {
  throw new Error("Woodland adventure pilots are directly authored; model baking is not enabled for this family.");
}

const outPath = `data/fragments/${id}.${ageBand}.${length}.json`;
// Read once, because both the overwrite guard and the --slot merge need it.
// Undefined means there is no corpus on disk yet, which is a full bake.
const existing: FragmentStore | undefined = existsSync(outPath)
  ? readCorpus(`${id}.${ageBand}.${length}.json`)
  : undefined;

// A dry run writes nothing, so the overwrite guard must not block it.
if (!dryRun && !flag("force") && existing) {
  // A corpus written by hand, or written in a session rather than by this
  // script, is not this script's to silently replace. This applies to a --slot
  // re-bake too: replacing one slot of reviewed prose is still replacing
  // reviewed prose, so it also has to be asked for explicitly.
  if (existing.provenance.kind !== "generated" || existing.provenance.via === "session") {
    throw new Error(
      `${outPath} was not produced by this script (${existing.provenance.kind}). Pass --force to replace it.`,
    );
  }
}

// --slot merges into a corpus, so there has to be one to merge into. Without
// this, a typo in --id would silently produce a one-slot corpus that the audit
// would then reject for missing slots, several minutes and several calls later.
if (onlySlot && !existing && !dryRun) {
  throw new Error(`--slot ${onlySlot} needs an existing ${outPath} to merge into; there is none.`);
}

const binds = readBinds(id);
const bindKeys = castKeys(binds);

/**
 * A partial re-bake must not be a way to silence the drift gate.
 *
 * `fragments:fingerprint` exists because the registry can move under a corpus:
 * a beat is rewritten and the committed paragraphs still describe the old one,
 * which the audit cannot see because slot ids are positional. Its `--write`
 * is documented as a claim a person makes after reading the prose, not a way
 * to make the check stop complaining.
 *
 * A --slot run regenerates one slot against the *current* registry while every
 * other slot still answers the old one. Stamping a fresh fingerprint on that
 * would make exactly the claim `--write` reserves for a person, silently, for
 * prose nobody re-read. So: refuse, and name the full re-bake as the fix. The
 * check is here rather than after the bake because the point is not to spend
 * the calls.
 */
if (onlySlot && !dryRun && existing) {
  const drift = compareFingerprint(
    existing.fingerprint,
    fingerprintForSource(source, ageBand, length, bindKeys),
  );
  if (drift.kind === "drift") {
    throw new Error(
      `${outPath} was baked before ${drift.changed.join(", ")} changed in the registry, so its other slots are already stale. ` +
        `Re-baking "${onlySlot}" alone would stamp a current fingerprint onto prose written for the old registry and hide that. ` +
        `Re-bake the whole corpus, or re-stamp with \`npm run fragments:fingerprint -- --write\` first if you have read the prose and it still fits.`,
    );
  }
  if (drift.kind === "algorithm") {
    throw new Error(
      `${outPath} carries fingerprint algorithm ${drift.found} and this build expects ${drift.expected}. Re-stamp or re-bake the whole corpus before a partial re-bake.`,
    );
  }
}

// One plan, only to learn the per-slot word target: it is a function of slot
// count, which is a function of length, so any seed gives the same answer.
const referencePlan = planForSource(source, ageBand, length, makeRng(1));
const targetWords = referencePlan.slots[0].targetWords;
const slotIds = slotSpace({
  spine: sourceSpine(source),
  expansions: sourceExpansions(source),
}).slotIds;

// Fail on a bad --slot before the first API call rather than after the last.
if (onlySlot && !slotIds.includes(onlySlot)) {
  throw new Error(
    `Unknown slot "${onlySlot}" for ${id}. This tale's slots are: ${slotIds.join(", ")}`,
  );
}
/** The slots this run will actually generate: one, or all of them. */
const slotsToBake = onlySlot ? [onlySlot] : slotIds;

const SYSTEM = `You write paragraphs for a bedtime story generator that assembles
finished tales from interchangeable pieces. You are not writing a story. You are
writing one slot of one, several times over, so that a program can pick any of
your versions and still get a story that reads as though one person wrote it.

This is a different job from writing prose, and these constraints are the job:

1. INTERCHANGEABLE. Each variant you write must work after ANY variant of the
   preceding beat and before ANY variant of the following one. So: refer to
   nothing a previous paragraph might or might not have mentioned. Open on the
   situation, not on a callback.

2. NO NEW CONCRETE THINGS. Named objects, creatures and places come from
   placeholders, listed below. Do not invent a helper, a gift, a token or a
   place of your own: the telling has already chosen those, and your paragraph
   would contradict them. Scenery, weather, sounds and textures are yours.

3. HAND OFF CLEANLY. End somewhere the next beat can begin from, whatever
   version of it runs.

4. PLACEHOLDERS ONLY. Write {{hero}} for the child's name, {{their}}/{{them}}/
   {{they}} for pronouns — assume they/them and plural agreement, so "{{they}}
   were", never "{{they}} was". Use {{name}} for a first mention of a bound
   object and {{name:the}} for every later mention in the same paragraph.

5. NEVER PUT A PREPOSITION BEFORE {{setting}}. The parent's own words land
   there verbatim and their shape is unknown: "Granny's attic" takes "in",
   "the seaside" takes "at", and you cannot tell which you will get. So let the
   words stand alone, or follow a comma, a colon or a copula. Write
   "{{setting}}, then." or "The place for tonight was {{setting}}." Never
   "in {{setting}}".

6. EVERY TALE ENDS IN SLEEP. The whole product is a wind-down arc. Nothing
   frightening, nothing unresolved, no peril. Sentences get shorter and softer as
   the tale goes on, and the final slot lands on a goodnight.

Return exactly the number of variants asked for. Make them genuinely different
from each other: different images, different sentence shapes, different ways in.
Variants that differ only in adjectives are worthless — a reader cannot tell
them apart, and the whole point is that they can.`;

const client = dryRun ? null : new Anthropic();
/**
 * Prompts a dry run displayed. Counted rather than derived from slot count,
 * because `place` fans out to one prompt per setting and every other slot is
 * one, so the two numbers are only equal for a bake that skips `place`.
 */
let dryRunPrompts = 0;
const slots: SlotFragments[] = [];

for (const slotId of slotsToBake) {
  // The place slot is the one slot with a tag dimension: a telling's classified
  // setting selects among its groups, so it needs one group per setting rather
  // than one group in total. Every other slot is setting-neutral by design —
  // see the additive-place argument in docs/procedural-assembly-design.md.
  const settings: (SettingId | null)[] =
    slotId === "place" ? [...SETTING_IDS] : [null];
  const groups: FragmentGroup[] = [];

  for (const setting of settings) {
    const prompt = promptFor(slotId, setting);
    if (dryRun) {
      dryRunPrompts += 1;
      const header = setting ? `${slotId} [setting: ${setting}]` : slotId;
      console.log(`\n${"=".repeat(72)}\n${header}\n${"=".repeat(72)}\n${prompt}`);
      continue;
    }

  // `parse()` with `zodOutputFormat` validates the response against the schema,
  // so a malformed batch fails here rather than at assembly time.
  const message = await client!.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    thinking: { type: "adaptive" },
    output_config: { effort: "high", format: zodOutputFormat(batchSchema) },
    system: SYSTEM,
    messages: [{ role: "user", content: prompt }],
  });

  // Bedtime prose is about as unlikely to be declined as text gets, but a
  // refusal arrives as HTTP 200 with this stop reason, so it has to be checked
  // before reading content. Server-side `fallbacks` would re-run the request on
  // another model automatically; it is left off here because combining it with
  // `parse()` is not something this script has been able to verify against the
  // live API, and a bake that fails loudly is better than one that quietly
  // changes model.
  if (message.stop_reason === "refusal") {
    throw new Error(`Refused on slot ${slotId}: ${message.stop_details?.explanation ?? ""}`);
  }

  const batch = message.parsed_output;
  if (!batch) throw new Error(`No parsed output for slot ${slotId}`);

    groups.push({
      tags: setting ? [slotTag(slotId), ["setting", setting]] : [slotTag(slotId)],
      fragments: batch.variants.map((variant, i) => ({
        id: setting ? `${slotId}#${setting}${i}` : `${slotId}#g${i}`,
        text: variant.text.trim(),
        ...(slotId === binds.introducedAt ? { binds: binds.bundles } : {}),
      })),
    });
  }

  if (dryRun) continue;
  slots.push({ slotId, groups });
  const total = groups.reduce((n, g) => n + g.fragments.length, 0);
  console.log(`${slotId}: ${total} variants across ${groups.length} group(s)`);
}

if (dryRun) {
  console.log(`\n(dry run: ${dryRunPrompts} prompt(s) across ${slotsToBake.length} slot(s), nothing generated)`);
  process.exit(0);
}

const today = new Date().toISOString().slice(0, 10);

/**
 * The slots to write.
 *
 * A full bake writes what it generated. A --slot re-bake writes the corpus that
 * was on disk with one slot swapped out, which keeps every other slot
 * byte-for-byte: re-baking `place` must not quietly rewrite prose a person
 * already read and approved. Order comes from the existing file rather than
 * from `slotIds`, for the same reason — nothing moves that was not asked for.
 */
const mergedSlots: readonly SlotFragments[] = onlySlot
  ? existing!.slots.map((slot) => (slot.slotId === onlySlot ? slots[0]! : slot))
  : slots;

// A --slot run against a corpus that somehow lacks that slot would otherwise
// write the file back with the new prose silently dropped by the map above.
if (onlySlot && !existing!.slots.some((slot) => slot.slotId === onlySlot)) {
  throw new Error(
    `${outPath} has no "${onlySlot}" slot to replace; it holds: ${existing!.slots.map((x) => x.slotId).join(", ")}`,
  );
}

/**
 * Provenance after a partial re-bake is genuinely mixed, so it says so rather
 * than claiming the whole file for whichever half ran last. The original record
 * is kept — a corpus written in a session is still mostly that corpus — and the
 * note carries what this run actually touched.
 */
const provenance: FragmentStore["provenance"] = onlySlot
  ? {
      ...(existing!.provenance.kind === "generated"
        ? existing!.provenance
        : { kind: "generated" as const, model: MODEL, via: "session" as const, at: today }),
      note: `Slot "${onlySlot}" re-baked by scripts/bake-fragments.ts with ${MODEL} on ${today}. Other slots are unchanged from the original bake.`,
    }
  : { kind: "generated", model: MODEL, via: "bake-script", at: today };

const store: FragmentStore = {
  sourceKind: source.kind,
  sourceId: id,
  ageBand,
  length,
  provenance,
  // Stamped here rather than by a separate pass, so a full bake can never
  // produce a corpus whose fingerprint is absent or already stale.
  //
  // A partial re-bake carries the existing one through untouched instead. The
  // guard above has already established that it matches, so recomputing would
  // give the same value where one is present; the case that matters is a
  // corpus that has none. There, writing a fresh fingerprint would turn a
  // corpus the gate currently fails as unverified into one it passes, on the
  // strength of regenerating a single slot. Absent stays absent.
  ...(onlySlot
    ? existing!.fingerprint
      ? { fingerprint: existing!.fingerprint }
      : {}
    : { fingerprint: fingerprintForSource(source, ageBand, length, bindKeys) }),
  slots: mergedSlots,
};

mkdirSync(DIR, { recursive: true });
writeFileSync(outPath, JSON.stringify(store, null, 2) + "\n");
console.log(
  onlySlot
    ? `\nWrote ${outPath} with slot "${onlySlot}" replaced and ${mergedSlots.length - 1} slot(s) untouched. Now run: npm run fragments:audit && npm run fragments:fingerprint`
    : `\nWrote ${outPath}. Now run: npm run fragments:audit && npm run fragments:fingerprint`,
);

// ---------------------------------------------------------------------------


function promptFor(slotId: string, setting: SettingId | null): string {
  return [
    ...sourceBriefing(source),
    `LISTENER: ${ageBand}. ${getAgeBand(ageBand).guidance}`,
    `TARGET LENGTH: about ${targetWords} words for this paragraph. The whole tale is about ${getLength(length, source.family).targetWords} words across ${referencePlan.slots.length} paragraphs.`,
    "",
    "THE FIXED SPINE OF THIS TALE, in order, so you know where your paragraph sits:",
    ...sourceSpine(source).map((beat, i) => `  spine:${i}  ${beat}`),
    "",
    `YOUR SLOT: ${slotId}`,
    `WHAT IT NARRATES: ${intentForSlot(source, slotId)}`,
    "",
    bindKeys.length
      ? `PLACEHOLDERS FOR THIS TALE'S CAST (use these, invent nothing): ${bindKeys
          .map((k) => `{{${k}}}`)
          .join(", ")}`
      : "This tale declares no bound cast, so refer to no named objects at all.",
    "",
    ...(setting
      ? [
          `THIS IS A PLACE PARAGRAPH, for the setting "${setting}".`,
          "",
          "READ THIS PART TWICE, BECAUSE IT IS THE OPPOSITE OF WHAT IT LOOKS LIKE.",
          "",
          `The setting is NOT where the tale happens. The tale happens where it has always happened — the world described in the briefing above, and that world does not move. The setting is where the CHILD is, tonight, listening. A parent typed it because that is the room or the weather around the bed.`,
          "",
          `So do not relocate the tale. Do not put ${
            setting === "other" ? "the parent's place" : SETTING_ENGLISH[setting].noun
          } into the story. If you write the tale as happening ${
            setting === "other" ? "there" : SETTING_ENGLISH[setting].locative
          }, every other paragraph will contradict you two minutes later, because they were written for the tale's own world and there are ${slotIds.length - 1} of them and one of you.`,
          "",
          "Your paragraph's job is to stand in the doorway between the two places and hold them both. Three ways that works, and you may use any of them:",
          "  - CONTRAST. Name where the listener is, then name how the tale's world differs, warmly. \"Deep snow, which the lion would not understand at all. His grassland is warm even at night.\"",
          "  - A THRESHOLD. Put something between the two and let it be the link: a window, a door, a wall, the dark. \"Cold out there, warm in here, and a door in between.\"",
          "  - CONSTANCY. Name where the listener is, then name the one thing the tale keeps wherever it is heard. \"That part is the same oven wherever the house happens to stand.\"",
          "",
          setting === "other"
            ? "The parent typed a place this app has no imagery for, so commit to NO imagery of your own: no trees, no sea, no room. Quote their words with {{setting}} and let the words do the work, then turn to the tale's world, which you may describe freely."
            : `Evoke ${SETTING_ENGLISH[setting].noun} at dusk where the listener is — its light, air, sounds and small comforts — and quote the parent's own words with {{setting}} exactly once. The tale's own world you may describe freely, because it is fixed and the other paragraphs agree with you about it.`,
          "",
          "Add no plot and no characters. Nothing here may matter later, because this paragraph is optional and most tellings will not have it.",
          "",
        ]
      : []),
    `Write ${variants} interchangeable variants of this one paragraph.`,
  ].join("\n");
}
