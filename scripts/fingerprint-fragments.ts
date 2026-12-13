/**
 * Verify, or stamp, each corpus against the registry it was baked from.
 *
 * The bake runs off CI, on a maintainer's machine with their own key, and
 * commits its output — the same arrangement `catalogue:build` and `motifs:build`
 * already use, and the reason no CI secret is needed anywhere in this
 * repository. This script is what makes that arrangement trustworthy.
 *
 * Without it, editing a tale type's beats leaves every check green while the
 * committed paragraphs describe the old beats. Slot ids are positional, so
 * coverage still lines up, nothing reads as dead, and distinctness is
 * unaffected. The gate is structurally blind to it. See `lib/fingerprint.ts`.
 *
 *   npm run fragments:fingerprint            # verify (what CI runs)
 *   npm run fragments:fingerprint -- --write # stamp, after reviewing a change
 *
 * `--write` is not a way to silence this check. It records "I have read this
 * corpus against the current registry and it still fits", which is a claim a
 * person makes, the same way `catalogue:build` is run deliberately rather than
 * to make `catalogue:check` stop complaining. If the beats changed in a way the
 * prose cannot absorb, the honest move is a rebake, not a stamp.
 */

import { writeFileSync } from "node:fs";
import { compareFingerprint, fingerprintAtu, fingerprintFable } from "../lib/fingerprint.ts";
import { DIR, castKeys, corpusFiles, readBinds, readCorpus } from "./corpus-files.ts";
import { getFable } from "../lib/fables.ts";
import {
  ORIGINAL_TALE_TYPES,
  getTaleType,
  type AgeBand,
  type TaleLength,
} from "../lib/tale-types.ts";

const write = process.argv.includes("--write");
const failures: string[] = [];
let stamped = 0;

for (const file of corpusFiles()) {
  const store = readCorpus(file);
  const keys = castKeys(readBinds(store.sourceId));
  const ageBand = store.ageBand as AgeBand;
  const length = store.length as TaleLength;

  let expected;
  if (store.sourceKind === "atu") {
    const taleType =
      getTaleType(store.sourceId) ??
      ORIGINAL_TALE_TYPES.find((t) => t.id === store.sourceId);
    if (!taleType) {
      failures.push(`${file}: unknown tale type ${store.sourceId}`);
      continue;
    }
    expected = fingerprintAtu({ taleType, ageBand, length, castKeys: keys });
  } else {
    const fable = getFable(store.sourceId);
    if (!fable) {
      failures.push(`${file}: unknown fable ${store.sourceId}`);
      continue;
    }
    expected = fingerprintFable({ fable, ageBand, length, castKeys: keys });
  }

  if (write) {
    // Key order matters only for the diff a reviewer reads, so the fingerprint
    // sits next to provenance, before the slots that dwarf it.
    const { slots, ...head } = store;
    writeFileSync(
      `${DIR}/${file}`,
      JSON.stringify({ ...head, fingerprint: expected, slots }, null, 2) + "\n",
    );
    stamped++;
    console.log(`  stamped ${file}`);
    continue;
  }

  const result = compareFingerprint(store.fingerprint, expected);
  switch (result.kind) {
    case "match":
      console.log(`  ok       ${file}`);
      break;
    case "missing":
      failures.push(
        `${file}: no fingerprint. Run \`npm run fragments:fingerprint -- --write\` once you have read this corpus against the current registry.`,
      );
      break;
    case "algorithm":
      failures.push(
        `${file}: fingerprint algorithm ${result.found}, this build expects ${result.expected}. Re-stamp with --write; the inputs covered have changed.`,
      );
      break;
    case "drift":
      failures.push(
        `${file}: ${result.changed.join(", ")} changed in the registry since this corpus was baked` +
          (store.provenance.kind === "generated" ? ` (${store.provenance.at})` : "") +
          `. Rebake it, or re-stamp with --write if the prose still fits.`,
      );
      break;
  }
}

if (failures.length) {
  console.error(`\n${failures.length} corpus/registry mismatch(es):`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(write ? `\nStamped ${stamped} corpus file(s).` : "\nEvery corpus matches its registry.");
