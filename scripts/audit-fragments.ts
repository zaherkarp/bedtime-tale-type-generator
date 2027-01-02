/**
 * The oatmeal gate: a build check over a baked fragment corpus.
 *
 * ## Why this has to be machinery
 *
 * Kate Compton's 10,000 bowls of oatmeal problem is the failure mode that would
 * kill assembly: ten thousand mathematically unique bowls, one perceived bowl of
 * oatmeal. Combination count proves nothing about perceived variety.
 *
 * Neither of the approaches this engine is built from had to mechanise that
 * check. In *Voyageur* and in *The Annals of the Parrigues* a person wrote every
 * fragment and read it as they wrote it, so a dead or dominant phrase was
 * visible in the writing. A generated corpus is written in bulk and read by
 * nobody, so Improv's `audit` — a debugging aid there — becomes a build gate
 * here. That is the one place this design asks more of the technique than its
 * sources did.
 *
 * ## What it checks
 *
 * 1. **Coverage** — every slot the plan can ask for has fragments. A hole here
 *    is a crash at bedtime, which is the worst possible place to find it.
 * 2. **Unknown placeholders** — a fragment that says `{{grandmother}}` when
 *    nothing binds `grandmother`. Caught here, it is a build failure; shipped,
 *    it is a missing word in a story being read aloud.
 * 3. **Unresolved placeholders** — the same thing proven by running, which also
 *    catches ordering mistakes: a fragment using `{{token}}` in a slot that can
 *    run before anything binds it.
 * 4. **Dead fragments** — never chosen across N tellings. Either its tags are
 *    unreachable, or `salience` is too tight. Both are data bugs, and a dead
 *    fragment is corpus you paid to generate and will never read.
 * 5. **Dominant fragments** — chosen in more than `--max-share` of the tellings
 *    that reached its slot, meaning the slot has no real variety whatever the
 *    fragment count says.
 * 6. **Length band** — the assembled word count against the family's own band.
 *    Only the fable family declares one (`lib/length.ts` gives 600-800 /
 *    900-1,200 / 1,300-1,600), and it declares it because the whole length
 *    argument there is architectural: a 200-word kernel has to support a
 *    bedtime story, and the extra length is supposed to come from the world
 *    around the kernel rather than from padding it. A corpus whose paragraphs
 *    are too short silently produces tellings outside the band it was written
 *    for. PLAN.md has had "measuring generated fable length against its target
 *    band" in its backlog since the fable family shipped.
 *
 * 7. **Distinctness** — mean pairwise trigram similarity between tellings. This
 *    is the crude, honest version of the oatmeal question. It cannot tell you
 *    whether the prose reads well — `scripts/preview-tellings.ts` and a person
 *    are the only way to know that — but it does catch a corpus whose tellings
 *    are quantitatively near-identical.
 *
 * Usage:
 *   npm run fragments:audit
 *   npm run fragments:audit -- --tellings 200 --max-share 0.6 --max-similarity 0.55
 */

import { corpusFiles, readCorpus } from "./corpus-files.ts";
import { findSource, planForSource, slotSpaceForSource } from "../lib/corpus-source.ts";
import { BIND_FORM_NAMES, UNIVERSAL_SLOTS, type FragmentStore } from "../lib/fragments.ts";
import { getLength } from "../lib/length.ts";
import { assemble, placeholderRefsIn } from "../lib/assemble.ts";
import { deriveSeed, makeRng, tellingSeed } from "../lib/seed.ts";
import { classifySetting } from "../lib/settings.ts";
import type { AgeBand, TaleLength } from "../lib/tale-types.ts";

function numArg(name: string, fallback: number): number {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? Number(process.argv[i + 1]) : fallback;
}

const TELLINGS = numArg("tellings", 120);
const MAX_SHARE = numArg("max-share", 0.6);
const MAX_SIMILARITY = numArg("max-similarity", 0.55);

/**
 * Settings the audit cycles through, one per telling.
 *
 * The audit has to cover the *input* space, not just the default one. Without
 * these, the plan never emits a place slot, every place fragment reads as dead,
 * and a corpus with a broken place pool would pass. They double as a check on
 * `classifySetting`: each string below is here because it classifies to a
 * different setting, and `undefined` is here because a telling with no place at
 * all is the common case.
 */
const SETTING_SAMPLES: readonly (string | undefined)[] = [
  undefined,
  "Granny's attic",
  "our garden in the rain",
  "the deep woods",
  "the long field behind the house",
  "the seaside",
  "the frosty lane",
  "a spaceship",
];

const failures: string[] = [];

for (const file of corpusFiles()) {
  const store: FragmentStore = readCorpus(file);
  console.log(`\n${file}  (${store.provenance.kind})`);

  // Both families are audited. The fable path used to be skipped here, which
  // meant a corpus for the second story family could not be checked at all —
  // and "skipping is honest" stops being honest once a corpus exists.
  const source = findSource(store.sourceId);
  if (!source) {
    failures.push(`${file}: unknown source ${store.sourceId} in either registry`);
    continue;
  }
  if (source.kind !== store.sourceKind) {
    failures.push(
      `${file}: declares sourceKind "${store.sourceKind}" but ${store.sourceId} is a ${source.kind} in the registry`,
    );
    continue;
  }

  // 1. Coverage. Optional slots are reported rather than failed: a corpus baked
  // before the place slot existed is incomplete, not broken, and assembly skips
  // an optional slot it has no pool for.
  const mode = store.mode ?? "wind-down";
  const space = slotSpaceForSource(source, mode);
  const optional = new Set(space.optionalSlotIds);
  const present = new Set(store.slots.map((s) => s.slotId));
  const missing = space.slotIds.filter((id) => !present.has(id));
  const missingRequired = missing.filter((id) => !optional.has(id));
  const missingOptional = missing.filter((id) => optional.has(id));

  if (missingRequired.length) {
    failures.push(`${file}: no fragments for slots ${missingRequired.join(", ")}`);
  }
  console.log(
    `  coverage: ${present.size}/${space.slotIds.length} slots` +
      (missingOptional.length ? `  (optional, not baked: ${missingOptional.join(", ")})` : ""),
  );

  // 2. Unknown placeholders, from the data alone.
  const boundKeys = new Set<string>();
  for (const slot of store.slots)
    for (const group of slot.groups)
      for (const fragment of group.fragments)
        for (const bundle of fragment.binds ?? [])
          for (const key of Object.keys(bundle)) boundKeys.add(key);

  const allowed = new Set<string>([...UNIVERSAL_SLOTS, ...boundKeys]);
  const forms = new Set<string>(BIND_FORM_NAMES);
  for (const slot of store.slots)
    for (const group of slot.groups)
      for (const fragment of group.fragments)
        for (const ref of placeholderRefsIn(fragment.text)) {
          if (!allowed.has(ref.name)) {
            failures.push(
              `${file}: fragment ${fragment.id} uses unknown placeholder {{${ref.name}}}`,
            );
            continue;
          }
          if (ref.form === undefined) continue;
          // A grammatical form is only meaningful on a bound value, and only
          // from the closed set. Checked statically as well as by running,
          // because a typo in a rarely-selected fragment would otherwise wait
          // for the telling that happens to pick it.
          if (!boundKeys.has(ref.name)) {
            failures.push(
              `${file}: fragment ${fragment.id} asks for form {{${ref.name}:${ref.form}}}, but ${ref.name} is not a bound value`,
            );
          } else if (!forms.has(ref.form)) {
            failures.push(
              `${file}: fragment ${fragment.id} asks for unknown form {{${ref.name}:${ref.form}}} (known: ${BIND_FORM_NAMES.join(", ")})`,
            );
          }
        }

  // 3-6. Run the corpus.
  const uses = new Map<string, number>();
  const slotReached = new Map<string, number>();
  const texts: string[] = [];
  const wordCounts: number[] = [];

  // Arc slots hold two wordings, so an even draw already sits at 50% against a
  // 60% limit. At 120 tellings chance alone crosses it now and then; more
  // tellings narrow the noise without loosening the limit.
  const tellings = mode === "arc" ? TELLINGS * 4 : TELLINGS;
  for (let i = 0; i < tellings; i++) {
    const heroName = `Hero${i}`;
    const settingText = SETTING_SAMPLES[i % SETTING_SAMPLES.length];
    const settingId = classifySetting(settingText);
    const seed = tellingSeed({
      heroName,
      sourceId: store.sourceId,
      ageBand: store.ageBand,
      length: store.length,
      nonce: String(i),
    });
    const plan = planForSource(
      source,
      store.ageBand as AgeBand,
      store.length as TaleLength,
      makeRng(deriveSeed(seed, "plan")),
      settingId,
      mode,
    );

    // No `used` set: each telling is an independent reader, which is the case
    // the distinctness measure is about. The deck draw is exercised by the unit
    // tests instead, where its behaviour can be asserted rather than averaged.
    const telling = assemble({
      plan,
      store,
      seed,
      details: { heroName, setting: settingText },
    });

    if (telling.unresolved.length) {
      failures.push(
        `${file}: seed ${seed} left {{${telling.unresolved.join("}}, {{")}}} unresolved`,
      );
    }
    for (const choice of telling.choices) {
      uses.set(choice.fragmentId, (uses.get(choice.fragmentId) ?? 0) + 1);
      slotReached.set(choice.slotId, (slotReached.get(choice.slotId) ?? 0) + 1);
    }
    texts.push(telling.text);
    wordCounts.push(countWords(telling.text));
  }

  // 4. Dead fragments.
  const dead: string[] = [];
  for (const slot of store.slots)
    for (const group of slot.groups)
      for (const fragment of group.fragments)
        if (!uses.has(fragment.id)) dead.push(fragment.id);
  if (dead.length) failures.push(`${file}: never chosen in ${tellings} tellings: ${dead.join(", ")}`);

  // 5. Dominant fragments, measured against how often their slot was reached
  // rather than against the telling count — an expansion slot that only appears
  // in a third of plans is not dominant for appearing in all of those.
  for (const [fragmentId, count] of uses) {
    const slotId = fragmentId.split("#")[0];
    const reached = slotReached.get(slotId) ?? 0;
    const share = reached > 0 ? count / reached : 0;
    if (share > MAX_SHARE) {
      failures.push(
        `${file}: ${fragmentId} fills ${(share * 100).toFixed(0)}% of its slot (limit ${(MAX_SHARE * 100).toFixed(0)}%)`,
      );
    }
  }
  console.log(`  fragments: ${uses.size} used, ${dead.length} dead`);

  // 6. Length band, where the family declares one.
  const band = getLength(store.length as TaleLength, mode === "arc" ? "arc" : source.family);
  const lo = Math.min(...wordCounts);
  const hi = Math.max(...wordCounts);
  const meanWords = Math.round(
    wordCounts.reduce((a, b) => a + b, 0) / wordCounts.length,
  );
  console.log(
    `  words: ${lo}-${hi} (mean ${meanWords}, target ${band.targetWords}` +
      (band.minWords ? `, band ${band.minWords}-${band.maxWords}` : ", no band") +
      ")",
  );
  if (band.minWords !== undefined && band.maxWords !== undefined) {
    if (lo < band.minWords) {
      failures.push(
        `${file}: shortest telling is ${lo} words, below the ${band.minWords}-word floor for a ${source.family} ${store.length}. Its paragraphs are too short for the slot count; lengthen them rather than adding slots.`,
      );
    }
    if (hi > band.maxWords) {
      failures.push(
        `${file}: longest telling is ${hi} words, above the ${band.maxWords}-word ceiling for a ${source.family} ${store.length}.`,
      );
    }
  }

  // 7. Distinctness.
  const { mean, max } = pairwiseSimilarity(texts);
  console.log(`  similarity: mean ${mean.toFixed(3)}, max ${max.toFixed(3)}`);
  if (mean > MAX_SIMILARITY) {
    failures.push(
      `${file}: mean similarity ${mean.toFixed(3)} exceeds ${MAX_SIMILARITY} — this is oatmeal`,
    );
  }
}

if (failures.length) {
  console.error(`\n${failures.length} problem(s):`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log("\nAll fragment corpora pass.");

/**
 * Mean and max pairwise Jaccard similarity over word trigrams.
 *
 * Trigrams rather than words because word overlap is dominated by "the" and the
 * hero's name and would read as similar no matter what. Jaccard rather than
 * anything cleverer because the number only has to be comparable to itself over
 * time: it is a regression guard, not a measurement of quality.
 *
 * Sampled above 40 tellings, since the pair count grows quadratically and the
 * mean stabilises long before the full matrix is computed.
 */
function pairwiseSimilarity(texts: readonly string[]): { mean: number; max: number } {
  const sample = texts.slice(0, 40);
  const sets = sample.map((t) => trigrams(t));
  let total = 0;
  let pairs = 0;
  let max = 0;

  for (let i = 0; i < sets.length; i++) {
    for (let j = i + 1; j < sets.length; j++) {
      const sim = jaccard(sets[i], sets[j]);
      total += sim;
      pairs++;
      if (sim > max) max = sim;
    }
  }
  return { mean: pairs > 0 ? total / pairs : 0, max };
}

/** Words in a telling, not counting the H1 title the engine prepends. */
function countWords(text: string): number {
  return text.replace(/^#.*$/m, "").trim().split(/\s+/).filter(Boolean).length;
}

function trigrams(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/^#.*$/m, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  const out = new Set<string>();
  for (let i = 0; i + 2 < words.length; i++) out.add(words.slice(i, i + 3).join(" "));
  return out;
}

function jaccard(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  let shared = 0;
  for (const item of a) if (b.has(item)) shared++;
  return shared / (a.size + b.size - shared);
}
