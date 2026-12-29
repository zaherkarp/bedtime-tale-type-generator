/**
 * The setting vocabulary, and the build-time map from a parent's own words to it.
 *
 * ## Why free text has to be classified at all
 *
 * The form in `lib/schema.ts` lets a parent type a place: "the seaside",
 * "Granny's attic", "our garden in the rain". The live storyteller can simply
 * read that and write around it. An assembled telling cannot: there is no model
 * at read time, and the prose it picks from was written in advance.
 *
 * Substituting the raw words into one sentence is the worst of the options, and
 * worse than ignoring them. "In the seaside" lands in one paragraph while the
 * other eight still say hearth, lane and cindery grate — a contradiction, not an
 * omission, and a contradiction is the one failure a parent reading aloud cannot
 * smooth over. So the words are classified into a small vocabulary that the bake
 * has actually written prose for.
 *
 * ## How the words still survive
 *
 * Classification picks which paragraph is eligible; the paragraph itself quotes
 * the parent's own words through `{{setting}}`. So a typed "Granny's attic"
 * selects the indoor pool and appears verbatim inside it. When nothing matches,
 * `"other"` selects a pool that references `{{setting}}` without committing to
 * any imagery, so the input is still honoured rather than silently dropped.
 *
 * ## Why a keyword map rather than something cleverer
 *
 * It has to run in a browser, offline, with no model, and give the same answer
 * every time so a telling stays reproducible from its seed. A synonym map does
 * that in a few hundred bytes. The cost is honest and worth stating: anything
 * outside the map falls to `"other"`, so the vocabulary's reach is exactly the
 * list below and nothing more.
 */

/**
 * The settings the bake writes prose for.
 *
 * Kept short on purpose. Every value here multiplies the corpus, and two
 * settings a child cannot tell apart earn nothing — the same argument the
 * audit's distinctness floor makes about fragments. `"other"` is not a place;
 * it is the pool for words that matched nothing.
 */
export const SETTING_IDS = [
  "indoor",
  "garden",
  "forest",
  "meadow",
  "sea",
  "snow",
  "other",
] as const;

export type SettingId = (typeof SETTING_IDS)[number];

/** A real place in the vocabulary, as opposed to the `"other"` fallback. */
export type NamedSettingId = Exclude<SettingId, "other">;

/**
 * Words that select each setting.
 *
 * Matched against whole words in the parent's text, so "shore" matches "the
 * rocky shore" but not "shoreditch". Longer entries may contain a space and are
 * matched as a phrase.
 *
 * These are English only, which is a real limit rather than an oversight: the
 * app has no localisation yet (`PLAN.md` lists it in the backlog), and a
 * localised build would need this map per language.
 */
const SYNONYMS: Readonly<Record<NamedSettingId, readonly string[]>> = {
  indoor: [
    "indoors", "inside", "room", "bedroom", "attic", "loft", "kitchen",
    "hearth", "fireside", "cottage", "house", "home", "cabin", "tent",
    "library", "blanket fort", "under the stairs",
  ],
  garden: [
    "garden", "backyard", "back yard", "yard", "allotment", "greenhouse",
    "orchard", "hedge", "vegetable patch", "flowerbed", "flower bed",
  ],
  forest: [
    "forest", "wood", "woods", "woodland", "trees", "jungle", "thicket",
    "grove", "copse", "rainforest",
  ],
  meadow: [
    "meadow", "field", "fields", "hill", "hills", "hillside", "moor",
    "heath", "prairie", "grassland", "pasture", "valley",
  ],
  sea: [
    "sea", "seaside", "beach", "shore", "seashore", "ocean", "coast",
    "harbour", "harbor", "island", "lighthouse", "rockpool", "rock pool",
    "tide", "boat", "lake", "river", "pond", "stream",
  ],
  snow: [
    "snow", "snowy", "winter", "ice", "icy", "frost", "frosty", "sledge",
    "sled", "mountain", "glacier", "arctic", "blizzard",
  ],
};

/**
 * Classify a parent's typed setting.
 *
 * - `null` when nothing was typed, which means a telling with no place
 *   paragraph at all. Absence of a place is not the same as an unplaced one.
 * - a named id when a word matches.
 * - `"other"` when something was typed and nothing matched, so the words are
 *   still quoted but no imagery is committed to.
 *
 * When a phrase names more than one place, **the earliest match in the text
 * wins**, with `SETTING_IDS` order breaking an exact tie.
 *
 * That rule replaced "first in `SETTING_IDS` order", which testing showed was
 * wrong rather than merely arbitrary: "the long field behind the house"
 * classified as indoor, because "house" is an indoor word and indoor sorts
 * first. A parent who typed that would get a cosy-room paragraph for a meadow
 * story. Reading position is the better rule because of how people write these
 * phrases — the place comes first and trailing material is landmarks ("behind
 * the house", "by the sea", "near the woods"). It also fixes "a snowy
 * hillside", which the old rule read as meadow.
 */
export function classifySetting(text: string | undefined): SettingId | null {
  const normalised = normalise(text);
  if (!normalised) return null;

  let best: { id: NamedSettingId; at: number } | undefined;

  for (const id of SETTING_IDS) {
    if (id === "other") continue;
    const at = earliestMatch(normalised, SYNONYMS[id]);
    if (at < 0) continue;
    // Strictly earlier wins; an exact tie keeps the first in SETTING_IDS order,
    // which is what the `<` rather than `<=` here preserves.
    if (!best || at < best.at) best = { id, at };
  }

  return best ? best.id : "other";
}

/** Index of the earliest whole-word match from `words`, or -1 for none. */
function earliestMatch(normalised: string, words: readonly string[]): number {
  let at = -1;
  for (const word of words) {
    const found = normalised.indexOf(` ${word} `);
    if (found >= 0 && (at < 0 || found < at)) at = found;
  }
  return at;
}

/** Lowercase, punctuation to spaces, collapsed, with guard spaces for matching. */
function normalise(text: string | undefined): string {
  const trimmed = text?.trim();
  if (!trimmed) return "";
  const cleaned = trimmed
    .toLowerCase()
    // Apostrophes join words ("granny's" -> "granny s"), which is what we want:
    // the possessive is never the place, the noun after it is.
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned ? ` ${cleaned} ` : "";
}

/** Every setting a fragment may be tagged for, for the bake and the audit. */
export const SETTING_TAG_VALUES: readonly string[] = SETTING_IDS;
