import { describe, expect, it } from "vitest";

import { ATU_TYPE_IDS } from "../../lib/atu-index";
import { BAKED_SOURCE_IDS } from "../../lib/corpus-store";
import type { TaleRequest } from "../../lib/schema";
import { tell } from "../../lib/tell";

function atuRequest(taleTypeId: string, over: Partial<Record<string, unknown>> = {}) {
  return {
    kind: "atu",
    taleTypeId,
    heroName: "Amara",
    ageBand: "6-8",
    length: "medium",
    ...over,
  } as TaleRequest;
}

/** A tale type in the catalogue that nothing has been baked for. */
const UNBAKED_ATU_ID = ATU_TYPE_IDS.find((id) => !BAKED_SOURCE_IDS.has(id))!;

describe("tell", () => {
  it("assembles a telling for a baked tale", async () => {
    const result = await tell(atuRequest("cinderella"));
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    // The contract the UI depends on: markdown, H1 title first.
    expect(result.telling.text).toMatch(/^#\s+\S/);
    expect(result.telling.unresolved).toEqual([]);
    expect(result.telling.choices.length).toBeGreaterThan(0);
    expect(result.exact).toBe(true);
    expect(result.served.sourceId).toBe("cinderella");
  });

  it("is deterministic in its seed", async () => {
    const a = await tell(atuRequest("cinderella"), { nonce: "7" });
    const b = await tell(atuRequest("cinderella"), { nonce: "7" });
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;
    expect(a.telling.text).toBe(b.telling.text);
    expect(a.telling.seed).toBe(b.telling.seed);
  });

  it("gives a different telling for a different nonce", async () => {
    // This is what "another one, please" relies on: the request is identical,
    // so without the nonce the seed and therefore the story would be too.
    const a = await tell(atuRequest("cinderella"), { nonce: "1" });
    const b = await tell(atuRequest("cinderella"), { nonce: "2" });
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;
    expect(a.telling.text).not.toBe(b.telling.text);
  });

  it("avoids paragraphs the reader has already seen", async () => {
    const first = await tell(atuRequest("cinderella"), { nonce: "1" });
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    const seen = new Set(first.telling.choices.map((c) => c.fragmentId));
    const second = await tell(atuRequest("cinderella"), { nonce: "1", used: seen });
    expect(second.ok).toBe(true);
    if (!second.ok) return;

    // Same seed as the first telling, so any difference is the deck draw
    // preferring unseen paragraphs rather than a different random sequence.
    const reused = second.telling.choices.filter((c) => seen.has(c.fragmentId));
    expect(reused.length).toBeLessThan(first.telling.choices.length);
  });

  it("reports a catalogue tale with no corpus as unbaked", async () => {
    const result = await tell(atuRequest(UNBAKED_ATU_ID));
    expect(result).toEqual({ ok: false, failure: "unbaked" });
  });

  it("reports an id in neither registry as an unknown source", async () => {
    const result = await tell(atuRequest("not-a-tale-at-all"));
    expect(result).toEqual({ ok: false, failure: "unknown-source" });
  });

  it("falls back to another variant and says it is not exact", async () => {
    // Nothing is baked at 9-12/long, so this exercises the fallback.
    const result = await tell(atuRequest("cinderella", { ageBand: "9-12", length: "long" }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.exact).toBe(false);
    expect(result.served.sourceId).toBe("cinderella");
  });

  it("quotes a typed setting without letting it contradict the prose", async () => {
    const result = await tell(
      atuRequest("cinderella", { setting: "a snowy village" }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.telling.unresolved).toEqual([]);
  });
});
