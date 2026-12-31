import { describe, expect, it } from "vitest";

import { BAKED_CORPORA } from "../../lib/corpus-registry";
import { BAKED_SOURCE_IDS, chooseCorpus, hasCorpus, loadCorpus } from "../../lib/corpus-store";

/**
 * The registry is generated from `data/fragments`, so these tests assert the
 * contract rather than a fixed list of tales: a corpus added to the repository
 * must not make them fail, only a broken lookup should.
 */
describe("corpus registry", () => {
  it("lists every baked corpus with a loader", () => {
    expect(BAKED_CORPORA.length).toBeGreaterThan(0);
    for (const corpus of BAKED_CORPORA) {
      const suffix = corpus.mode === "arc" ? ".arc" : "";
      expect(corpus.key).toBe(`${corpus.sourceId}.${corpus.ageBand}.${corpus.length}${suffix}`);
    }
  });

  it("reports which tales have a corpus", () => {
    for (const corpus of BAKED_CORPORA) {
      expect(hasCorpus(corpus.sourceId)).toBe(true);
      expect(BAKED_SOURCE_IDS.has(corpus.sourceId)).toBe(true);
    }
    expect(hasCorpus("not-a-tale")).toBe(false);
  });
});

describe("chooseCorpus", () => {
  const sample = BAKED_CORPORA[0];

  it("prefers an exact age band and length", () => {
    const choice = chooseCorpus(sample.sourceId, sample.ageBand, sample.length);
    expect(choice).toEqual({ key: sample.key, exact: true });
  });

  it("falls back to another variant of the same tale, flagged inexact", () => {
    // A band nothing is baked for, so the fallback is the only way to answer.
    const choice = chooseCorpus(sample.sourceId, "9-12", "long");
    expect(choice?.exact).toBe(false);
    expect(choice?.key.startsWith(`${sample.sourceId}.`)).toBe(true);
  });

  it("chooses the story model by age before anything else", () => {
    expect(chooseCorpus("cinderella", "3-5", "medium")?.key).toBe("cinderella.6-8.medium");
    expect(chooseCorpus("cinderella", "6-8", "medium")).toEqual({ key: "cinderella.6-8.medium.arc", exact: true });
    expect(chooseCorpus("cinderella", "9-12", "medium")).toEqual({ key: "cinderella.9-12.medium.arc", exact: true });
    // Asking for an unwritten length must not hand over the younger band.
    expect(chooseCorpus("cinderella", "9-12", "long")).toEqual({ key: "cinderella.9-12.medium.arc", exact: false });
  });

  it("never falls back across tales", () => {
    // The central guarantee: a degraded answer is the right story at the wrong
    // size, never a different story. An unbaked tale has no answer at all.
    expect(chooseCorpus("a-tale-with-no-corpus", "6-8", "medium")).toBeUndefined();
  });
});

describe("loadCorpus", () => {
  it("loads the corpus a key points at", async () => {
    const sample = BAKED_CORPORA[0];
    const match = await loadCorpus(sample.sourceId, sample.ageBand, sample.length);
    expect(match?.exact).toBe(true);
    expect(match?.store.sourceId).toBe(sample.sourceId);
    expect(match?.store.ageBand).toBe(sample.ageBand);
    expect(match?.store.length).toBe(sample.length);
    expect(match?.store.slots.length).toBeGreaterThan(0);
  });

  it("returns undefined for a tale with no corpus", async () => {
    expect(await loadCorpus("a-tale-with-no-corpus", "6-8", "medium")).toBeUndefined();
  });

  it("serves repeat loads from cache", async () => {
    const sample = BAKED_CORPORA[0];
    const first = await loadCorpus(sample.sourceId, sample.ageBand, sample.length);
    const second = await loadCorpus(sample.sourceId, sample.ageBand, sample.length);
    // Same object identity, so a parent pressing "another one, please" does not
    // re-parse the corpus on every telling.
    expect(first?.store).toBe(second?.store);
  });
});
