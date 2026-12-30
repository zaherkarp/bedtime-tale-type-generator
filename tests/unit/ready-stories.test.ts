import { describe, expect, it } from "vitest";
import { READY_GROUPS, READY_STORY_COUNT } from "@/lib/ready-stories";
import { parseStory } from "@/lib/story";

describe("the shipped ready-to-read stories", () => {
  it("contains all 110 unique stories in the six intended groups", () => {
    const tales = READY_GROUPS.flatMap((g) => g.stories);
    expect(READY_STORY_COUNT).toBe(110);
    expect(READY_GROUPS.map((g) => g.stories.length)).toEqual([11, 11, 11, 33, 22, 22]);
    expect(new Set(tales.map((t) => t.id)).size).toBe(110);
    expect(new Set(tales.map((t) => t.text)).size).toBe(110);
    for (const tale of tales) {
      const parsed = parseStory(tale.text);
      expect(parsed.title).toBe(tale.title);
      expect(parsed.body.length).toBeGreaterThan(200);
      expect(tale.ageBand).toBe("6-8");
      expect(tale.length).toBe("medium");
    }
  });
});
