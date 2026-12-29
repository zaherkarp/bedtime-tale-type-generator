import { describe, expect, it } from "vitest";
import { SETTING_IDS, classifySetting } from "@/lib/settings";

describe("classifySetting", () => {
  it("distinguishes nothing typed from something unrecognised", () => {
    // These are different products, not two spellings of one. Nothing typed
    // means a telling with no place paragraph; something unrecognised means a
    // paragraph that quotes the words while committing to no imagery.
    expect(classifySetting(undefined)).toBeNull();
    expect(classifySetting("")).toBeNull();
    expect(classifySetting("   ")).toBeNull();
    expect(classifySetting("a spaceship")).toBe("other");
  });

  it("maps a parent's own phrasing onto the baked vocabulary", () => {
    expect(classifySetting("the seaside")).toBe("sea");
    expect(classifySetting("Granny's attic")).toBe("indoor");
    expect(classifySetting("the deep woods")).toBe("forest");
    expect(classifySetting("our garden in the rain")).toBe("garden");
    expect(classifySetting("the frosty lane")).toBe("snow");
  });

  it("lets the earliest place in the text win, not the first in the id order", () => {
    // The rule this replaced was wrong, not merely arbitrary: "house" is an
    // indoor word and indoor sorts first, so "the long field behind the house"
    // classified as indoor and a meadow story got a cosy-room paragraph.
    // Trailing material in these phrases is landmarks, not the place.
    expect(classifySetting("the long field behind the house")).toBe("meadow");
    expect(classifySetting("the woods near our house")).toBe("forest");
    expect(classifySetting("a snowy hillside")).toBe("snow");
    expect(classifySetting("the garden by the sea")).toBe("garden");
  });

  it("matches whole words, so a place name is not found inside another word", () => {
    // "shore" must not match "Shoreditch", or a London street becomes the sea.
    expect(classifySetting("Shoreditch")).toBe("other");
    expect(classifySetting("the seashell shop")).toBe("other");
  });

  it("reads through punctuation and possessives", () => {
    expect(classifySetting("  GRANNY'S ATTIC!  ")).toBe("indoor");
    expect(classifySetting("the sea, at night")).toBe("sea");
  });

  it("is deterministic, because a telling replays from its seed", () => {
    for (const text of ["the seaside", "a spaceship", "Granny's attic"]) {
      expect(classifySetting(text)).toBe(classifySetting(text));
    }
  });

  it("keeps 'other' last, since it is the fallback and not a place", () => {
    expect(SETTING_IDS[SETTING_IDS.length - 1]).toBe("other");
  });
});
