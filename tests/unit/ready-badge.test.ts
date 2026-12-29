/**
 * Tests for the readiness marking that the pickers and the browse page use.
 *
 * These are deliberately written against the *contract* rather than against the
 * three ids that happen to be baked today. The whole point of this feature is
 * that the baked set grows — the next bake adds a corpus and regenerates
 * `lib/corpus-registry.ts` — so a test that asserts "cinderella is ready" would
 * keep passing while silently testing nothing, and a test that asserts "the
 * frog king is not ready" would start failing the moment somebody does the work
 * this feature exists to encourage.
 */

import { describe, expect, it } from "vitest";
import { isReady, readyFirst } from "@/components/ReadyBadge";
import { BAKED_SOURCE_IDS, hasCorpus } from "@/lib/corpus-store";
import { ATU_TYPE_IDS } from "@/lib/atu-index";
import { FABLE_IDS } from "@/lib/fables";
import { WOODLAND_ADVENTURE_IDS } from "@/lib/woodland-adventures";

describe("isReady", () => {
  it("agrees with the corpus store for every id in all catalogues", () => {
    // The badge must never disagree with the thing that actually loads the
    // prose. If these two ever diverge, a card says "Ready tonight" and then
    // fails at Generate, which is the exact defect this feature was added to
    // remove.
    for (const id of [...ATU_TYPE_IDS, ...FABLE_IDS, ...WOODLAND_ADVENTURE_IDS]) {
      expect(isReady(id), id).toBe(hasCorpus(id));
    }
  });

  it("is true for exactly the baked source ids", () => {
    const readyIds = [...ATU_TYPE_IDS, ...FABLE_IDS, ...WOODLAND_ADVENTURE_IDS].filter(isReady);
    expect(new Set(readyIds)).toEqual(new Set(BAKED_SOURCE_IDS));
  });

  it("is false for an id that is in no catalogue at all", () => {
    expect(isReady("not-a-real-tale")).toBe(false);
  });

  it("finds at least one ready tale, or the app can tell no stories", () => {
    // A guard against a regression in the generated registry: an empty
    // BAKED_SOURCE_IDS would make every assertion above vacuously true.
    expect(BAKED_SOURCE_IDS.size).toBeGreaterThan(0);
  });
});

describe("readyFirst", () => {
  const items = [...ATU_TYPE_IDS].map((id) => ({ id }));

  it("puts every ready item before every unready one", () => {
    const sorted = readyFirst(items, (i) => i.id);
    const lastReady = sorted.findLastIndex((i) => isReady(i.id));
    const firstUnready = sorted.findIndex((i) => !isReady(i.id));
    // -1 for either means the list is all one kind, which is trivially sorted.
    if (lastReady !== -1 && firstUnready !== -1) {
      expect(lastReady).toBeLessThan(firstUnready);
    }
  });

  it("keeps the original relative order within each group", () => {
    // Stability is the property that lets this be layered on top of editorial
    // ordering without scrambling it, so it is tested directly rather than
    // assumed from the spec.
    const sorted = readyFirst(items, (i) => i.id);
    const readyIn = items.filter((i) => isReady(i.id)).map((i) => i.id);
    const readyOut = sorted.filter((i) => isReady(i.id)).map((i) => i.id);
    expect(readyOut).toEqual(readyIn);

    const restIn = items.filter((i) => !isReady(i.id)).map((i) => i.id);
    const restOut = sorted.filter((i) => !isReady(i.id)).map((i) => i.id);
    expect(restOut).toEqual(restIn);
  });

  it("does not mutate its input", () => {
    const original = [{ id: "a" }, { id: "b" }];
    const copy = [...original];
    readyFirst(original, (i) => i.id);
    expect(original).toEqual(copy);
  });

  it("returns the same number of items it was given", () => {
    expect(readyFirst(items, (i) => i.id)).toHaveLength(items.length);
  });

  it("handles an empty list", () => {
    expect(readyFirst([], (i: { id: string }) => i.id)).toEqual([]);
  });
});
