import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { assemble } from "@/lib/assemble";
import type { FragmentStore } from "@/lib/fragments";
import { planAtu } from "@/lib/narration-plan";
import { deriveSeed, makeRng, tellingSeed } from "@/lib/seed";
import { classifySetting } from "@/lib/settings";
import { ORIGINAL_TALE_TYPES } from "@/lib/tale-types";

/**
 * A Formula Tale's form is its repetition, which puts a demand on the engine
 * that neither of the other corpora makes.
 *
 * ATU 2025's registry says it outright: spine:1 goes off "with a merry little
 * rhyme", spine:3 is "the refrain repeats and slows", and two of its four
 * signature elements are "a repeating, sing-song refrain" and "a growing parade
 * of gentle chasers". Paragraph variants are written independently, so without
 * a shared value three variants of spine:1 and three of spine:3 would each
 * invent their own rhyme and the form would simply collapse.
 *
 * `binds` turns out to be exactly the mechanism, with no engine change: a
 * refrain is a bind whose value is a sentence rather than a noun phrase, and a
 * plain string needs no inflection. These tests are what stop that breaking.
 */
const corpus: FragmentStore = JSON.parse(
  readFileSync("data/fragments/the-gingerbread-man.6-8.medium.json", "utf8"),
);
const gingerbread = ORIGINAL_TALE_TYPES.find((t) => t.id === "the-gingerbread-man")!;
const binds = JSON.parse(
  readFileSync("data/fragments/the-gingerbread-man.binds.json", "utf8"),
) as { introducedAt: string; bundles: { refrain: string }[] };

const REFRAINS = binds.bundles.map((b) => b.refrain);

/**
 * Does the telling contain this bound value?
 *
 * Case-insensitive on the first letter only, because the assembler capitalises
 * a bound value that lands at a sentence start — "{{chasers}} joined the
 * chase" renders as "A hen, a sheep and one puzzled pig joined the chase". That
 * is the feature working, and a naive `toContain` misses it. The rest of the
 * value is compared exactly, so a changed noun still fails.
 */
function mentions(text: string, value: string): boolean {
  if (text.includes(value)) return true;
  const capitalised = value.charAt(0).toUpperCase() + value.slice(1);
  return text.includes(capitalised);
}

function tell(i: number) {
  const heroName = `Child${i}`;
  // Vary the setting too, so the place paragraph is in play for a third of them.
  const typed = i % 3 === 0 ? undefined : i % 3 === 1 ? "the seaside" : "our garden";
  const seed = tellingSeed({
    heroName,
    sourceId: "the-gingerbread-man",
    ageBand: "6-8",
    length: "medium",
    nonce: String(i),
  });
  const plan = planAtu(
    gingerbread,
    "6-8",
    "medium",
    makeRng(deriveSeed(seed, "plan")),
    classifySetting(typed),
  );
  return assemble({ plan, store: corpus, seed, details: { heroName, setting: typed } });
}

describe("the Formula Tale's refrain", () => {
  it("is drawn from the reviewed cast, never invented by a paragraph", () => {
    expect(REFRAINS.length).toBeGreaterThan(1);
    for (const slot of corpus.slots) {
      for (const group of slot.groups) {
        for (const fragment of group.fragments) {
          // No fragment may contain a refrain literally: it must come through
          // {{refrain}}, or two variants of the same slot could disagree.
          for (const refrain of REFRAINS) {
            expect(fragment.text).not.toContain(refrain);
          }
        }
      }
    }
  });

  it("appears exactly once per telling, and repeats within it", () => {
    // The whole form: one rhyme, come back around. A telling carrying two
    // different refrains would read as two different stories spliced together.
    for (let i = 0; i < 300; i++) {
      const out = tell(i);
      expect(out.unresolved).toEqual([]);

      const present = REFRAINS.filter((r) => out.text.includes(r));
      expect(present).toHaveLength(1);
      const occurrences = out.text.split(present[0]).length - 1;
      expect(occurrences).toBeGreaterThanOrEqual(2);
    }
  });

  it("spreads across every bundle rather than favouring one", () => {
    const counts = new Map<string, number>();
    for (let i = 0; i < 400; i++) {
      const out = tell(i);
      const refrain = REFRAINS.find((r) => out.text.includes(r))!;
      counts.set(refrain, (counts.get(refrain) ?? 0) + 1);
    }
    expect(counts.size).toBe(REFRAINS.length);
    for (const n of counts.values()) {
      // Uniform would be 100 each; this is a bias check, not a precision one.
      expect(n).toBeGreaterThan(50);
    }
  });
});

describe("the Formula Tale's cumulative parade", () => {
  it("names the same chasers throughout, introduced once and referred back to", () => {
    // The other half of the form. spine:2 introduces the parade and spine:3 and
    // spine:4 refer to it, so the introduction and later-mention forms have to
    // describe one set of animals.
    for (let i = 0; i < 200; i++) {
      const out = tell(i);
      const chasers = out.bindings.chasers;
      expect(chasers).toBeDefined();
      expect(typeof chasers).not.toBe("string");
      if (typeof chasers === "string" || !chasers) continue;

      // Whichever bundle won, its own forms are the ones in the text, and no
      // other bundle's are.
      expect(mentions(out.text, chasers.a)).toBe(true);
      const others = binds.bundles
        .map((b) => (b as unknown as { chasers: { a: string } }).chasers.a)
        .filter((a) => a !== chasers.a);
      for (const other of others) expect(mentions(out.text, other)).toBe(false);
    }
  });

  it("keeps the runaway and the refrain from different bundles out of one telling", () => {
    // Correlation is the point of a bundle: the refrain suits the runaway's
    // voice, and every trio of chasers ends on a slow one so the parade can run
    // out of puff in spine:3.
    for (let i = 0; i < 200; i++) {
      const out = tell(i);
      const refrain = REFRAINS.find((r) => out.text.includes(r))!;
      const bundle = binds.bundles.find((b) => b.refrain === refrain)! as unknown as {
        runaway: { a: string };
        chasers: { a: string };
      };
      expect(mentions(out.text, bundle.runaway.a)).toBe(true);
      expect(mentions(out.text, bundle.chasers.a)).toBe(true);
    }
  });
});
