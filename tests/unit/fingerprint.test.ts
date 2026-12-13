import { describe, expect, it } from "vitest";
import {
  FINGERPRINT_ALGORITHM,
  compareFingerprint,
  fingerprintAtu,
  type CorpusFingerprint,
} from "@/lib/fingerprint";
import {
  ORIGINAL_TALE_TYPES,
  type AgeBand,
  type TaleLength,
  type TaleType,
} from "@/lib/tale-types";

const cinderella = ORIGINAL_TALE_TYPES.find((t) => t.id === "cinderella")!;

interface Inputs {
  ageBand: AgeBand;
  length: TaleLength;
  castKeys: readonly string[];
}

const base: Inputs = { ageBand: "6-8", length: "medium", castKeys: ["helper", "gift"] };

function fp(taleType: TaleType = cinderella, overrides: Partial<Inputs> = {}) {
  return fingerprintAtu({ taleType, ...base, ...overrides });
}

/** The same tale type with one field changed, for the drift assertions. */
function edited(changes: Partial<TaleType>): TaleType {
  return { ...cinderella, ...changes };
}

describe("fingerprintAtu", () => {
  it("is stable for unchanged inputs", () => {
    expect(fp()).toEqual(fp());
  });

  it("names 'beats' when a beat's wording changes", () => {
    // This is the exact drift that left the whole suite green before: slot ids
    // are positional, so coverage still lined up while every spine:1 paragraph
    // described a beat the registry no longer had.
    const after = fp(
      edited({
        beats: cinderella.beats.map((b, i) =>
          i === 1 ? "A talking fox arrives with a riddle and three brass keys" : b,
        ),
      }),
    );
    expect(compareFingerprint(fp(), after)).toEqual({ kind: "drift", changed: ["beats"] });
  });

  it("names 'beats' when two beats are merely reordered", () => {
    // Order is meaningful precisely because slot ids are positional: swap two
    // beats and every spine fragment is attached to the wrong one, even though
    // the set of beats is identical.
    const swapped = [...cinderella.beats];
    [swapped[2], swapped[3]] = [swapped[3], swapped[2]];
    expect(compareFingerprint(fp(), fp(edited({ beats: swapped })))).toEqual({
      kind: "drift",
      changed: ["beats"],
    });
  });

  it("does not care about the order of things whose order is not meaningful", () => {
    // Signature elements become `element` tags, so membership decides which
    // groups are reachable; their order in the registry decides nothing.
    const shuffled = [...cinderella.signatureElements].reverse();
    expect(compareFingerprint(fp(), fp(edited({ signatureElements: shuffled })))).toEqual({
      kind: "match",
    });
  });

  it("names the one part that moved, and only that part", () => {
    expect(compareFingerprint(fp(), fp(edited({ tone: "brisk and arch" })))).toEqual({
      kind: "drift",
      changed: ["tone"],
    });
    expect(compareFingerprint(fp(), fp(edited({ label: "Ashenputtel" })))).toEqual({
      kind: "drift",
      changed: ["identity"],
    });
    expect(compareFingerprint(fp(), fp(cinderella, { castKeys: ["helper"] }))).toEqual({
      kind: "drift",
      changed: ["cast"],
    });
  });

  it("separates age band and length, so a corpus is per-combination", () => {
    // A corpus baked for 3-5 must not satisfy the check for 6-8: the age
    // guidance goes verbatim into the prompt, and the length sets paragraph size.
    expect(compareFingerprint(fp(), fp(cinderella, { ageBand: "3-5" })).kind).toBe("drift");
    expect(compareFingerprint(fp(), fp(cinderella, { length: "long" })).kind).toBe("drift");
  });

  it("covers every registry field the bake prompt actually reads", () => {
    // A field the prompt uses but the fingerprint ignores is a silent staleness
    // hole. Pinning the part names is what makes adding one a deliberate act.
    expect(Object.keys(fp().parts).sort()).toEqual([
      "audience",
      "beats",
      "cast",
      "elements",
      "identity",
      "length",
      "settings",
      "tone",
    ]);
  });
});

describe("compareFingerprint", () => {
  it("reports an absent fingerprint as missing, not as drift", () => {
    // The two need different actions: one wants a stamp, the other a rebake.
    expect(compareFingerprint(undefined, fp())).toEqual({ kind: "missing" });
  });

  it("reports an older algorithm as such, rather than listing every part", () => {
    const stale: CorpusFingerprint = { algorithm: 0, parts: fp().parts };
    expect(compareFingerprint(stale, fp())).toEqual({
      kind: "algorithm",
      found: 0,
      expected: FINGERPRINT_ALGORITHM,
    });
  });

  it("notices a part that has been added or removed, not just changed", () => {
    const withoutBeats = Object.fromEntries(
      Object.entries(fp().parts).filter(([name]) => name !== "beats"),
    );
    expect(
      compareFingerprint({ algorithm: FINGERPRINT_ALGORITHM, parts: withoutBeats }, fp()),
    ).toEqual({ kind: "drift", changed: ["beats"] });
  });
});
