import { describe, expect, it } from "vitest";
import {
  planAtu,
  planFable,
  slotIntent,
  slotSpace,
  slotTag,
  slugify,
} from "@/lib/narration-plan";
import { makeRng } from "@/lib/seed";
import { ORIGINAL_TALE_TYPES } from "@/lib/tale-types";
import { FABLES } from "@/lib/fables";

const cinderella = ORIGINAL_TALE_TYPES.find((t) => t.id === "cinderella")!;
const lionAndMouse = FABLES.find((f) => f.expansionBeats && f.expansionBeats.length > 2)!;

/** Every seed a plan might be built from, for the property-style assertions. */
const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);

describe("planAtu", () => {
  it("narrates every spine beat, in order, exactly once", () => {
    // The product depends on this. An ATU telling that drops or reorders a beat
    // stops being recognisable as its tale type, which is the whole offer.
    for (const seed of SEEDS) {
      const plan = planAtu(cinderella, "6-8", "long", makeRng(seed));
      const spine = plan.slots.filter((s) => s.kind === "spine").map((s) => s.id);
      expect(spine).toEqual(cinderella.beats.map((_, i) => `spine:${i}`));
    }
  });

  it("opens with the opener and lands on the coda", () => {
    for (const seed of SEEDS.slice(0, 50)) {
      const plan = planAtu(cinderella, "3-5", "medium", makeRng(seed));
      expect(plan.slots[0].kind).toBe("opener");
      expect(plan.slots[plan.slots.length - 1].kind).toBe("coda");
    }
  });

  it("never puts an expansion between the final beat and the coda", () => {
    // A digression after the resolution is exactly how a wind-down loses its
    // landing, so the last spine beat and the coda must stay adjacent.
    for (const seed of SEEDS) {
      const plan = planAtu(cinderella, "9-12", "long", makeRng(seed));
      const kinds = plan.slots.map((s) => s.kind);
      expect(kinds[kinds.length - 2]).toBe("spine");
    }
  });

  it("spends more slots on a longer story and none on a short one", () => {
    const count = (length: "short" | "medium" | "long") =>
      planAtu(cinderella, "6-8", length, makeRng(5)).slots.filter(
        (s) => s.kind === "expansion",
      ).length;
    expect(count("short")).toBe(0);
    expect(count("medium")).toBe(2);
    expect(count("long")).toBe(4);
  });

  it("varies which beats are dwelt on between seeds", () => {
    // This is the layer that is supposed to carry perceived variety. If every
    // seed produced the same shape, only wording would differ and the output
    // would be oatmeal however many fragments existed.
    const shapes = new Set(
      SEEDS.slice(0, 40).map((seed) =>
        planAtu(cinderella, "6-8", "medium", makeRng(seed))
          .slots.map((s) => s.id)
          .join(">"),
      ),
    );
    expect(shapes.size).toBeGreaterThan(3);
  });

  it("is reproducible from the same seed", () => {
    const a = planAtu(cinderella, "6-8", "medium", makeRng(99));
    const b = planAtu(cinderella, "6-8", "medium", makeRng(99));
    expect(b).toEqual(a);
  });

  it("only ever asks for slots that slotSpace promises", () => {
    // The bake writes fragments for `slotSpace`. If a plan could ask for a slot
    // outside it, that slot would be permanently empty and assembly would throw
    // at bedtime — and the audit could not catch it, because the fragments would
    // not exist to be counted as dead.
    const promised = new Set(
      slotSpace({ spine: cinderella.beats, expansions: "positional" }).slotIds,
    );
    for (const seed of SEEDS) {
      for (const length of ["short", "medium", "long"] as const) {
        for (const slot of planAtu(cinderella, "6-8", length, makeRng(seed)).slots) {
          expect(promised.has(slot.id)).toBe(true);
        }
      }
    }
  });

  it("foregrounds signature elements as model tags, never as slots", () => {
    // The ordering bug this encodes: signature elements are plot motifs, and a
    // motif cannot be dwelt on before the beat that introduces it. They belong
    // in the selection model, not the running order.
    const plan = planAtu(cinderella, "6-8", "long", makeRng(11));
    expect(plan.modelTags.some((t) => t[0] === "element")).toBe(true);
    expect(plan.slots.every((s) => !s.id.includes("element"))).toBe(true);
  });
});

describe("planFable", () => {
  it("plays every core beat once and keeps expansion beats in authored order", () => {
    // `lib/fables.ts` documents coreBeats as playing once, cleanly, and never
    // repeating for length; expansionBeats are authored as a sequence (a walk
    // home belongs after the encounter), so their relative order is meaningful.
    for (const seed of SEEDS.slice(0, 60)) {
      const plan = planFable(lionAndMouse, "6-8", "long", makeRng(seed));
      expect(plan.slots.filter((s) => s.kind === "spine").map((s) => s.id)).toEqual(
        lionAndMouse.coreBeats.map((_, i) => `spine:${i}`),
      );

      const authoredOrder = lionAndMouse.expansionBeats!.map((b) => `expansion:${slugify(b)}`);
      const used = plan.slots.filter((s) => s.kind === "expansion").map((s) => s.id);
      const positions = used.map((id) => authoredOrder.indexOf(id));
      expect(positions).toEqual(positions.slice().sort((a, b) => a - b));
    }
  });

  it("gives a fable more room than a folktale at the same length", () => {
    const fable = planFable(lionAndMouse, "6-8", "short", makeRng(1)).slots.filter(
      (s) => s.kind === "expansion",
    ).length;
    const folktale = planAtu(cinderella, "6-8", "short", makeRng(1)).slots.filter(
      (s) => s.kind === "expansion",
    ).length;
    expect(fable).toBeGreaterThan(folktale);
  });
});

describe("slugify", () => {
  it("produces a stable, tag-safe key from a beat", () => {
    expect(slugify("A small token that leads to a warm recognition")).toBe(
      "a-small-token-that",
    );
  });
});

describe("the place slot", () => {
  it("appears only when a setting classified, and only once", () => {
    const without = planAtu(cinderella, "6-8", "medium", makeRng(1), null);
    expect(without.slots.filter((s) => s.kind === "place")).toEqual([]);

    const withPlace = planAtu(cinderella, "6-8", "medium", makeRng(1), "sea");
    expect(withPlace.slots.filter((s) => s.kind === "place")).toHaveLength(1);
  });

  it("sits immediately after the opener, before anything happens in it", () => {
    // Establishing the place before the spine begins is what keeps it additive:
    // nothing later has to be revisited, and no other paragraph commits to a
    // place, so a contradiction is structurally impossible.
    for (const seed of SEEDS.slice(0, 30)) {
      const plan = planAtu(cinderella, "6-8", "long", makeRng(seed), "forest");
      expect(plan.slots[0].kind).toBe("opener");
      expect(plan.slots[1].kind).toBe("place");
    }
  });

  it("is optional, so a corpus with no place pool still tells a story", () => {
    const plan = planAtu(cinderella, "6-8", "medium", makeRng(1), "snow");
    const place = plan.slots.find((s) => s.kind === "place")!;
    expect(place.optional).toBe(true);
    // Everything else must stay mandatory: a missing spine beat is a hole in
    // the tale and should stop the build, not be skipped at bedtime.
    for (const slot of plan.slots.filter((s) => s.kind !== "place")) {
      expect(slot.optional).toBeUndefined();
    }
  });

  it("puts the classified setting in the model, so wrong-place fragments are excluded", () => {
    const plan = planAtu(cinderella, "6-8", "medium", makeRng(1), "sea");
    expect(plan.modelTags).toEqual(
      expect.arrayContaining([["setting", "sea"]]),
    );
  });

  it("does not add a setting tag when nothing was typed", () => {
    const plan = planAtu(cinderella, "6-8", "medium", makeRng(1), null);
    expect(plan.modelTags.some((t) => t[0] === "setting")).toBe(false);
  });

  it("is in slotSpace, marked optional, so the bake writes it and the audit forgives it", () => {
    const space = slotSpace({ spine: cinderella.beats, expansions: "positional" });
    expect(space.slotIds).toContain("place");
    expect(space.optionalSlotIds).toEqual(["place"]);
  });
});

describe("slotTag", () => {
  it("never produces an undefined element, for any slot in the space", () => {
    // The bug this guards: the bake had its own copy of this logic, which split
    // on ":" after special-casing opener and coda. "place" has no colon, so it
    // produced ["slot", "place", undefined], which JSON.stringify writes as
    // ["slot", "place", null]. Reloaded, that excludes every place group and a
    // telling with a setting throws instead of telling a story.
    const space = slotSpace({ spine: cinderella.beats, expansions: "positional" });
    for (const id of space.slotIds) {
      const tag = slotTag(id);
      expect(tag.every((part) => typeof part === "string" && part.length > 0)).toBe(true);
      // Survives the round-trip a corpus file makes.
      expect(JSON.parse(JSON.stringify(tag))).toEqual(tag);
    }
  });

  it("agrees with the tag the plan actually emits for every slot", () => {
    // This is the assertion that makes the shared function worth having: the
    // bake tags fragments by slot id, the plan tags the slot it is resolving,
    // and if the two ever disagree the fragments become unreachable.
    for (const seed of SEEDS.slice(0, 40)) {
      for (const setting of [null, "sea"] as const) {
        for (const length of ["short", "medium", "long"] as const) {
          const plan = planAtu(cinderella, "6-8", length, makeRng(seed), setting);
          for (const slot of plan.slots) {
            expect(slot.tags).toEqual([slotTag(slot.id)]);
          }
        }
      }
    }
  });

  it("gives a two-element tag to an id with no colon and three to one with", () => {
    expect(slotTag("opener")).toEqual(["slot", "opener"]);
    expect(slotTag("place")).toEqual(["slot", "place"]);
    expect(slotTag("coda")).toEqual(["slot", "coda"]);
    expect(slotTag("spine:3")).toEqual(["slot", "spine", "3"]);
    expect(slotTag("expansion:after-1")).toEqual(["slot", "expansion", "after-1"]);
  });
});

describe("slotIntent", () => {
  const fableSpace = slotSpace({
    spine: lionAndMouse.coreBeats,
    expansions: lionAndMouse.expansionBeats!,
  });
  const atuSpace = slotSpace({ spine: cinderella.beats, expansions: "positional" });

  it("answers for every slot in the space, not just the ones a plan chose", () => {
    // The bug this exists for: the bake looked intents up in one sampled plan.
    // That plan holds only the slots it chose — no place slot unless a setting
    // was passed, and two of four expansions at short length — so everything
    // missing fell through to a fallback that pulled a beat number out of the
    // slug. A real bake would have sent "Linger on the world around beat
    // sounds" for expansion:the-sounds-of-the, and the single word "place" for
    // all seven place pools.
    for (const [space, input] of [
      [fableSpace, { title: lionAndMouse.title, spine: lionAndMouse.coreBeats, expansions: lionAndMouse.expansionBeats! }],
      [atuSpace, { title: cinderella.label, spine: cinderella.beats, expansions: "positional" as const }],
    ] as const) {
      for (const id of space.slotIds) {
        const intent = slotIntent(id, input);
        expect(intent.length).toBeGreaterThan(20);
        expect(intent).not.toBe(id);
        // The old fallback's signature: a non-numeric word where a beat goes.
        expect(intent).not.toMatch(/around beat \D/);
      }
    }
  });

  it("gives a fable's named expansion its authored text verbatim", () => {
    for (const beat of lionAndMouse.expansionBeats!) {
      expect(
        slotIntent(`expansion:${slugify(beat)}`, {
          title: lionAndMouse.title,
          spine: lionAndMouse.coreBeats,
          expansions: lionAndMouse.expansionBeats!,
        }),
      ).toBe(beat);
    }
  });

  it("agrees with the intent the plan puts on the slot", () => {
    // Same guarantee slotTag has: one convention, one implementation. Three
    // separate bugs in this architecture have come from two copies drifting.
    for (const seed of SEEDS.slice(0, 20)) {
      for (const setting of [null, "sea"] as const) {
        const plan = planAtu(cinderella, "6-8", "long", makeRng(seed), setting);
        for (const slot of plan.slots) {
          expect(slot.intent).toBe(
            slotIntent(slot.id, {
              title: cinderella.label,
              spine: cinderella.beats,
              expansions: "positional",
            }),
          );
        }
      }
    }
  });

  it("refuses a slot it cannot describe rather than inventing one", () => {
    const input = { title: "T", spine: cinderella.beats, expansions: "positional" as const };
    expect(() => slotIntent("nonsense", input)).toThrow(/unrecognised slot/);
    expect(() => slotIntent("spine:99", input)).toThrow(/No spine beat/);
    expect(() => slotIntent("expansion:sideways", input)).toThrow(/Malformed positional/);
  });
});
