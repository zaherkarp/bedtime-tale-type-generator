import { describe, expect, it } from "vitest";
import { BAKED_CORPORA } from "@/lib/corpus-registry";
import { hasMode } from "@/lib/corpus-store";
import { findSource } from "@/lib/corpus-source";
import type { TaleRequest } from "@/lib/schema";
import { ARC_STEPS, STORY_ARCS } from "@/lib/story-arcs";
import { storyModeFor } from "@/lib/story-mode";
import { tell } from "@/lib/tell";

function requestFor(sourceId: string, ageBand: string): TaleRequest {
  const kind = findSource(sourceId)!.kind;
  const id = kind === "atu" ? { taleTypeId: sourceId } : kind === "fable" ? { fableId: sourceId } : { adventureId: sourceId };
  return { kind, ...id, heroName: "Nim", ageBand, length: "medium" } as TaleRequest;
}

describe("story model by age", () => {
  it("keeps bedtime for 3-5 and gives the two older groups an arc", () => {
    expect(["3-5", "6-8", "9-12"].map(storyModeFor)).toEqual(["wind-down", "arc", "arc"]);
  });

  it("covers every tale that can be told, at both older ages", () => {
    // Otherwise the header would cross out Bedtime above a bedtime story.
    const tellable = [...new Set(BAKED_CORPORA.map((c) => c.sourceId))].sort();
    expect(STORY_ARCS.map((a) => a.sourceId).sort()).toEqual(tellable);
    for (const id of tellable) {
      expect(hasMode(id, "arc")).toBe(true);
      const ages = BAKED_CORPORA.filter((c) => c.sourceId === id && c.mode === "arc").map((c) => c.ageBand);
      expect(ages.sort()).toEqual(["6-8", "9-12"]);
    }
  });
});

describe.each(STORY_ARCS)("$sourceId arc", (arc) => {
  it.each(["6-8", "9-12"])("tells all eight steps in order at %s, about the hero", async (age) => {
    const outputs = new Set<string>();
    for (let i = 0; i < 20; i++) {
      const result = await tell(requestFor(arc.sourceId, age), { nonce: String(i) });
      if (!result.ok) throw new Error(result.failure);
      const { telling } = result;
      expect(result.exact).toBe(true);
      expect(telling.choices.map((c) => c.slotId)).toEqual(ARC_STEPS.map((s) => `arc:${s}`));
      expect(telling.unresolved).toEqual([]);

      const [title, ...paragraphs] = telling.text.trim().split(/\n\n/);
      expect(title).toBe(`# Nim and ${arc.title}`);
      expect(paragraphs).toHaveLength(8);
      // The point of the model: the hero is in every step, not a listener.
      for (const p of paragraphs) expect(p).toContain("Nim");
      expect(telling.text).not.toMatch(/goodnight|sleepy|\{\{/i);
      outputs.add(telling.text);
    }
    expect(outputs.size).toBeGreaterThan(10);
  });
});
