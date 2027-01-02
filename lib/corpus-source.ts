/**
 * Which registry a corpus belongs to, and the family-specific answers every
 * script needs from it.
 *
 * One dispatch, not four. The audit, the preview, the bake and the fingerprint
 * check all have to ask the same questions — what is the spine, what are the
 * expansions, how do I build a plan, how do I fingerprint it — and this session
 * has twice watched a duplicated convention drift into a bug: the bake's own
 * slot-tag logic produced a place pool the assembler silently excluded, and its
 * own binds reader missed the cast file entirely.
 *
 * The source families genuinely differ, which is the point of keeping the contrast
 * explicit here rather than smearing it across call sites:
 *
 * | | ATU folktale | Fable |
 * | --- | --- | --- |
 * | Spine | `beats` | `coreBeats` |
 * | Expansions | positional, `after-N` | named and ordered, from `expansionBeats` |
 * | Flavour tag | `tone` | first of `themes` |
 * | Length band | 300/600/900 words | 700/1050/1450 |
 * | Element tags | `signatureElements` | none |
 */

import type { CorpusFingerprint } from "./fingerprint.ts";
import { fingerprintArc, fingerprintAtu, fingerprintFable, fingerprintWoodlandAdventure } from "./fingerprint.ts";
import type { StoryFamily } from "./length.ts";
import { ARC_STEPS, getStoryArc, type StoryArc } from "./story-arcs.ts";
import type { StoryMode } from "./story-mode.ts";
import {
  planArc,
  planAtu,
  planFable,
  planWoodlandAdventure,
  slotIntent,
  slotSpace,
  type NarrationPlan,
} from "./narration-plan.ts";
import type { Rng } from "./seed.ts";
import type { SettingId } from "./settings.ts";
import { getFable, type Fable } from "./fables.ts";
import { getWoodlandAdventure, type WoodlandAdventure } from "./woodland-adventures.ts";
import {
  ORIGINAL_TALE_TYPES,
  getTaleType,
  type AgeBand,
  type TaleLength,
  type TaleType,
} from "./tale-types.ts";

export type CorpusSource =
  | { kind: "atu"; family: Exclude<StoryFamily, "arc">; taleType: TaleType }
  | { kind: "fable"; family: Exclude<StoryFamily, "arc">; fable: Fable }
  | { kind: "woodland-adventure"; family: Exclude<StoryFamily, "arc">; adventure: WoodlandAdventure };

/**
 * Look a source up by id, across all three registries.
 *
 * ATU first because it is the larger catalogue and the ids do not collide; a
 * fable id is a slug of our own title and an ATU id is a slug of a type name.
 */
export function findSource(id: string): CorpusSource | undefined {
  const taleType = getTaleType(id) ?? ORIGINAL_TALE_TYPES.find((t) => t.id === id);
  if (taleType) return { kind: "atu", family: "folktale", taleType };

  const fable = getFable(id);
  if (fable) return { kind: "fable", family: "fable", fable };

  const adventure = getWoodlandAdventure(id);
  if (adventure) return { kind: "woodland-adventure", family: "woodland-adventure", adventure };

  return undefined;
}

/**
 * Look a source up, or fail with a message naming the registries.
 *
 * Returns a non-optional type so a script's later functions keep the narrowing:
 * a top-level `if (!source) throw` narrows only the statements after it, not the
 * bodies of hoisted functions that close over it.
 */
export function requireSource(id: string): CorpusSource {
  const source = findSource(id);
  if (!source) {
    throw new Error(`Unknown source: ${id} (not an ATU tale type, curated fable, or original woodland adventure)`);
  }
  return source;
}

/** A human-facing label, for a script's output. */
export function sourceTitle(source: CorpusSource): string {
  return source.kind === "atu" ? source.taleType.label : source.kind === "fable" ? source.fable.title : source.adventure.title;
}

/** The causal spine that must play in full, in order, exactly once. */
export function sourceSpine(source: CorpusSource): readonly string[] {
  return source.kind === "atu" ? source.taleType.beats : source.kind === "fable" ? source.fable.coreBeats : source.adventure.coreBeats;
}

/**
 * What the expansion slots are made of.
 *
 * `"positional"` for ATU, because its signature elements are plot motifs and a
 * motif cannot be dwelt on before the beat that introduces it — so an ATU
 * expansion is atmosphere attached to a position. A fable's `expansionBeats`
 * are authored world-building in a meaningful order, so they stay named.
 */
export function sourceExpansions(source: CorpusSource): "positional" | readonly string[] {
  return source.kind === "atu" ? "positional" : source.kind === "fable" ? (source.fable.expansionBeats ?? []) : source.adventure.expansionBeats;
}

/** The id every registry agrees on, whichever family the source is from. */
function idOf(source: CorpusSource): string {
  return source.kind === "atu" ? source.taleType.id : source.kind === "fable" ? source.fable.id : source.adventure.id;
}

/** An arc corpus with no arc beside it has nothing to be planned from. */
function requireArc(source: CorpusSource): StoryArc {
  const arc = getStoryArc(idOf(source));
  if (!arc) throw new Error(`No story arc for ${idOf(source)} in lib/story-arcs.ts`);
  return arc;
}

/** Every slot a corpus must fill, for whichever model it was written for. */
export function slotSpaceForSource(
  source: CorpusSource,
  mode: StoryMode,
): { slotIds: string[]; optionalSlotIds: string[] } {
  return mode === "arc"
    ? { slotIds: ARC_STEPS.map((step) => `arc:${step}`), optionalSlotIds: [] }
    : slotSpace({ spine: sourceSpine(source), expansions: sourceExpansions(source) });
}

export function planForSource(
  source: CorpusSource,
  ageBand: AgeBand,
  length: TaleLength,
  rng: Rng,
  settingId: SettingId | null = null,
  // The mode of the corpus being told, not of the age asked for: a tale whose
  // arc is unwritten falls back to its calm corpus and needs the calm plan.
  mode: StoryMode = "wind-down",
): NarrationPlan {
  if (mode === "arc") return planArc(requireArc(source), source.kind, ageBand, length);
  return source.kind === "atu"
    ? planAtu(source.taleType, ageBand, length, rng, settingId)
    : source.kind === "fable"
      ? planFable(source.fable, ageBand, length, rng, settingId)
      : planWoodlandAdventure(source.adventure, ageBand, length, rng);
}

/**
 * What a slot narrates, for any slot in this source's `slotSpace`.
 *
 * The bake must use this rather than looking the slot up in a sampled plan: one
 * plan holds only the slots it chose, so the place slot and any unselected
 * expansion would fall through to a fallback and produce a prompt with no usable
 * instruction.
 */
export function intentForSlot(source: CorpusSource, slotId: string): string {
  return slotIntent(slotId, {
    title: sourceTitle(source),
    spine: sourceSpine(source),
    expansions: sourceExpansions(source),
  });
}

export function fingerprintForSource(
  source: CorpusSource,
  ageBand: AgeBand,
  length: TaleLength,
  castKeys: readonly string[],
  mode: StoryMode = "wind-down",
): CorpusFingerprint {
  if (mode === "arc") return fingerprintArc({ arc: requireArc(source), ageBand, length });
  return source.kind === "atu"
    ? fingerprintAtu({ taleType: source.taleType, ageBand, length, castKeys })
    : source.kind === "fable"
      ? fingerprintFable({ fable: source.fable, ageBand, length, castKeys })
      : fingerprintWoodlandAdventure({ adventure: source.adventure, ageBand, length, castKeys });
}

/**
 * What the bake prompt needs to say about this tale beyond its spine.
 *
 * A fable carries adaptation metadata that an ATU type has no equivalent of:
 * `lib/fables.ts` records per fable which traditional elements must be
 * preserved, softened, substituted or removed, precisely so the judgement is
 * reviewable in a pull request rather than delegated to the model on every
 * request. A bake that ignored it would be throwing away the thing that makes
 * the fable corpus defensible.
 */
export function sourceBriefing(source: CorpusSource): string[] {
  if (source.kind === "atu") {
    const t = source.taleType;
    return [
      `TALE TYPE: ${t.label} (${t.atuNumber}, ${t.category})`,
      `TONE: ${t.tone}`,
    ];
  }

  if (source.kind === "woodland-adventure") {
    const story = source.adventure;
    return [
      `ORIGINAL WOODLAND ADVENTURE: ${story.title}`,
      `SETUP: ${story.setup}`,
      `THEMES: ${story.themes.join("; ")}`,
      ...story.adaptationNotes,
    ];
  }
  const f = source.fable;
  const a = f.adaptation;
  const lines = [
    `FABLE: ${f.title} (${f.tradition}${f.region ? `, ${f.region}` : ""})`,
    `WHAT IT IS ABOUT: ${f.themes.join("; ")}`,
    `THE SETUP, FOR A PARENT: ${f.setup}`,
  ];
  if (f.characters?.length) lines.push(`THE TRADITIONAL CAST, BY ROLE: ${f.characters.join("; ")}`);
  lines.push(
    "",
    "ADAPTATION, which is not optional and not yours to re-decide:",
    `  concerns in the traditional telling: ${a.concerns.join(", ")}`,
    `  preserve: ${a.preserve.join(" / ")}`,
  );
  if (a.soften?.length) lines.push(`  soften: ${a.soften.join(" / ")}`);
  if (a.substitute?.length) lines.push(`  substitute: ${a.substitute.join(" / ")}`);
  if (a.remove?.length) lines.push(`  remove entirely: ${a.remove.join(" / ")}`);
  lines.push(
    "",
    "Write no traditional or modern prose from any edition. The structured notes",
    "above and our own summaries are all you have, and all you need.",
  );
  return lines;
}
