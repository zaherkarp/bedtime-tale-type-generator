/**
 * Read one telling per setting, from the same seed, and say what the setting
 * actually changed.
 *
 * ## Why this exists as a script rather than a scratch file
 *
 * The additive-place design (see `docs/procedural-assembly-design.md`) rests on
 * a claim that cannot be checked by reading one telling: that a typed setting
 * colours a telling through the `place` paragraph and that no other paragraph
 * contradicts it. Checking that means holding every input fixed except the
 * setting and diffing the results, which is exactly what a person reading
 * previews one at a time cannot do reliably.
 *
 * It is deliberately a *measurement*, not a gate. `scripts/audit-fragments.ts`
 * is the build gate; this prints numbers and prose for a person to judge,
 * because the interesting failure — prose that contradicts itself — is not one
 * a regex can be trusted to find. The lexical flags below are a reading aid
 * with a known false-positive rate, and the script says so in its own output
 * rather than letting a reader mistake them for findings.
 *
 * Usage:
 *   npm run vet:settings                  # every corpus that has a place slot
 *   npm run vet:settings -- --id cinderella
 *   npm run vet:settings -- --id cinderella --full     # print the tellings
 */

import { assemble } from "../lib/assemble.ts";
import { planForSource, requireSource } from "../lib/corpus-source.ts";
import { classifySetting, SETTING_IDS, type SettingId } from "../lib/settings.ts";
import { deriveSeed, makeRng } from "../lib/seed.ts";
import type { FragmentStore } from "../lib/fragments.ts";
import { corpusFiles, readCorpus } from "./corpus-files.ts";

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
const full = process.argv.includes("--full");
const onlyId = arg("id", "");

/**
 * What a parent would actually type for each setting.
 *
 * Not the bare setting ids: `classifySetting("indoor")` returns `"other"`,
 * because the classifier matches the words parents use and "indoor" is not one
 * of them. Passing ids here would have vetted the `other` pool seven times and
 * reported that the setting changes nothing, which is true but for the wrong
 * reason. Each phrase below is asserted to classify as its own setting.
 */
const PARENT_PHRASES: Record<Exclude<SettingId, "other">, string> = {
  indoor: "a warm bedroom",
  garden: "the garden at dusk",
  forest: "deep in the forest",
  meadow: "a wide meadow",
  sea: "the rocky shore",
  snow: "deep snow",
};

for (const [id, phrase] of Object.entries(PARENT_PHRASES)) {
  const got = classifySetting(phrase);
  if (got !== id) {
    throw new Error(`Vetting phrase "${phrase}" classifies as ${got}, not ${id}.`);
  }
}

/**
 * Imagery that cannot be true in every setting a fragment can run in.
 *
 * Narrow on purpose. The design doc's standard is that place nouns surviving
 * any weather stay (a lane under snow is still a lane); what must go is ground
 * cover, growing things and dry warmth, which deep snow and a rocky shore both
 * contradict. A wider pattern flags most of an outdoor tale and tells a reader
 * nothing.
 *
 * It still over-flags, and the known case is instructive: a place paragraph
 * that frames the setting as the *listener's* place and keeps the tale in its
 * own world makes its grassland correct, not contradictory. So a flag here is a
 * line to read, not a defect found.
 */
const INCOMPATIBLE =
  /\b(grass|grassland|lawn|cow parsley|dust|dusty|midges?|swifts?|bees?|butterfl\w+|blossom|in bloom|flowers?|green leaves|warm earth|barefoot)\b/i;

/** One telling, reduced to what this script compares. */
interface Reading {
  setting: SettingId;
  /** slotId -> fragmentId, so two settings' choices can be diffed. */
  chosen: Map<string, string>;
  placeText: string;
  text: string;
}

function readCorpusFile(file: string): { store: FragmentStore; id: string } {
  const store = readCorpus(file);
  return { store, id: store.sourceId };
}

const files = corpusFiles().filter((f) => {
  const store = readCorpus(f);
  if (onlyId && store.sourceId !== onlyId) return false;
  // A corpus with no place slot cannot respond to a setting at all. That is a
  // real finding for the tales it applies to, reported rather than skipped.
  return true;
});

if (files.length === 0) {
  throw new Error(onlyId ? `No corpus found for --id ${onlyId}.` : "No corpora found.");
}

let corporaWithPlace = 0;

for (const file of files) {
  const { store, id } = readCorpusFile(file);
  const hasPlace = store.slots.some((s) => s.slotId === "place");

  console.log(`\n${"=".repeat(74)}\n${id}  (${store.ageBand}, ${store.length})\n${"=".repeat(74)}`);

  if (!hasPlace) {
    console.log(
      "  No place slot. A typed setting cannot change this telling at all — the\n" +
        "  parent's words are classified and then have nowhere to land. For the\n" +
        "  woodland pilots this is by design and the form says so; for anything\n" +
        "  else it is a silent no-op.",
    );
    continue;
  }
  corporaWithPlace += 1;

  const source = requireSource(id);
  // One seed for every setting, so the setting is the only varying input and a
  // difference in the output can only have come from it.
  const seed = 20260101;
  const readings: Reading[] = [];

  for (const setting of SETTING_IDS) {
    if (setting === "other") continue;
    const phrase = PARENT_PHRASES[setting];
    const plan = planForSource(
      source,
      store.ageBand as never,
      store.length as never,
      makeRng(deriveSeed(seed, "plan")),
      setting,
    );
    const telling = assemble({
      plan,
      store,
      seed,
      details: { heroName: "Ada", setting: phrase },
    });
    const chosen = new Map(telling.choices.map((c) => [c.slotId, c.fragmentId]));
    // By position, not by searching for the parent's phrase: the fragment may
    // open with it, in which case the rendered text is capitalised and a
    // substring match silently fails. `text` is the H1 followed by one
    // paragraph per entry in `choices`, in order, so the offset is exact.
    const placeAt = telling.choices.findIndex((c) => c.slotId === "place");
    const paragraphs = telling.text.split("\n\n");
    const placeParagraph =
      placeAt >= 0
        ? (paragraphs[placeAt + 1] ?? "(place paragraph index out of range)")
        : "(this telling did not run a place slot)";
    readings.push({ setting, chosen, placeText: placeParagraph, text: telling.text });
  }

  // --- 1. Which slots actually responded to the setting? ---------------------
  const allSlots = new Set(readings.flatMap((r) => [...r.chosen.keys()]));
  const varying = [...allSlots].filter(
    (slotId) => new Set(readings.map((r) => r.chosen.get(slotId) ?? "-")).size > 1,
  );
  console.log(
    `\n  Slots whose chosen fragment changed with the setting: ${
      varying.length ? varying.join(", ") : "none"
    }`,
  );
  console.log(`  Slots held constant: ${allSlots.size - varying.length} of ${allSlots.size}`);

  // --- 2. Flagged imagery in the paragraphs that did NOT respond -------------
  // Over the whole pool, not over the fragments this seed happened to pick.
  // One telling shows a tenth of the corpus, so a seed-scoped scan reports zero
  // for a corpus that has the defect and simply did not draw it tonight — which
  // is precisely the reading error this script exists to prevent.
  let flagged = 0;
  let scanned = 0;
  const examples: string[] = [];
  for (const slot of store.slots) {
    if (slot.slotId === "place") continue;
    for (const fragment of slot.groups.flatMap((g) => g.fragments)) {
      scanned += 1;
      const m = fragment.text.match(INCOMPATIBLE);
      if (m) {
        flagged += 1;
        if (examples.length < 6) examples.push(`      ${fragment.id}: "${m[0]}"`);
      }
    }
  }
  console.log(
    `  Non-place fragments in the whole pool carrying weather-bound imagery: ${flagged} of ${scanned}`,
  );
  if (examples.length) {
    console.log("    (read these against the snow and sea tellings; some are fine)");
    console.log(examples.join("\n"));
  }

  // --- 3. The place paragraphs, which are the whole of the setting's effect --
  console.log("\n  The place paragraph per setting:");
  for (const r of readings) {
    console.log(`\n    [${r.setting}] ${r.placeText.replace(/\n/g, "\n    ")}`);
  }

  if (full) {
    for (const r of readings) {
      console.log(`\n${"-".repeat(74)}\n${id} / ${r.setting}\n${"-".repeat(74)}\n${r.text}`);
    }
  }
}

console.log(
  `\n${"=".repeat(74)}\n` +
    `${corporaWithPlace} corpus/corpora could respond to a setting at all.\n` +
    "Flags above are a reading aid, not findings: a place paragraph that frames\n" +
    "the setting as the listener's own and leaves the tale in its world makes\n" +
    "its tale-world imagery correct. Read the snow and sea tellings to judge.",
);
