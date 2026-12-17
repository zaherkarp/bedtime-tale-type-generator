import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  clearSeenFragments,
  loadSeenFragments,
  recordSeenFragments,
  type SeenChoice,
} from "../../lib/seen-fragments";

/** A minimal localStorage, installed on a `window` the module will find. */
function installStorage(
  overrides: Partial<Record<"getItem" | "setItem" | "removeItem", () => never>> = {},
) {
  const data = new Map<string, string>();
  const storage = {
    getItem: overrides.getItem ?? ((k: string) => data.get(k) ?? null),
    setItem: overrides.setItem ?? ((k: string, v: string) => void data.set(k, v)),
    removeItem: overrides.removeItem ?? ((k: string) => void data.delete(k)),
  };
  vi.stubGlobal("window", { localStorage: storage });
  return data;
}

function choice(slotId: string, fragmentId: string, poolSize: number): SeenChoice {
  return { slotId, fragmentId, poolSize };
}

beforeEach(() => {
  vi.unstubAllGlobals();
});

describe("seen fragments", () => {
  it("remembers what a corpus showed", () => {
    installStorage();
    recordSeenFragments("cinderella.6-8.medium", [choice("opener", "opener#g0", 3)]);
    expect(loadSeenFragments("cinderella.6-8.medium").has("opener#g0")).toBe(true);
  });

  it("keys history by corpus, so one tale does not poison another", () => {
    // The defect this guards: fragment ids are NOT unique across corpora. The
    // three shipped corpora hold 149 fragments but only 65 distinct ids, and
    // `opener#g0` is in all three. A flat history made reading Cinderella mark
    // most of The Gingerbread Man as already seen.
    installStorage();
    recordSeenFragments("cinderella.6-8.medium", [choice("opener", "opener#g0", 3)]);

    expect(loadSeenFragments("the-gingerbread-man.6-8.medium").has("opener#g0")).toBe(
      false,
    );
    expect(loadSeenFragments("cinderella.6-8.medium").has("opener#g0")).toBe(true);
  });

  it("never remembers every option in a slot, so the deck keeps cycling", () => {
    // The other half of the same defect: with a flat capped list, dedup meant
    // the cap was never reached, nothing expired, and once a slot's variants
    // had all been read `assemble` fell back to an unrestricted shuffle
    // forever. Each slot must always leave at least one option unseen.
    installStorage();
    const key = "cinderella.6-8.medium";
    const pool = ["opener#g0", "opener#g1", "opener#g2"];

    // Read far more times than the pool is deep.
    for (let i = 0; i < 20; i++) {
      recordSeenFragments(key, [choice("opener", pool[i % pool.length], pool.length)]);
      const seen = loadSeenFragments(key);
      const unseen = pool.filter((id) => !seen.has(id));
      expect(unseen.length, `after ${i + 1} readings`).toBeGreaterThan(0);
    }
  });

  it("forgets the oldest choice in a slot first", () => {
    installStorage();
    const key = "k";
    recordSeenFragments(key, [choice("s", "a", 3)]);
    recordSeenFragments(key, [choice("s", "b", 3)]);
    recordSeenFragments(key, [choice("s", "c", 3)]);

    const seen = loadSeenFragments(key);
    // Pool of 3 keeps 2: the two most recent.
    expect(seen.has("c")).toBe(true);
    expect(seen.has("b")).toBe(true);
    expect(seen.has("a")).toBe(false);
  });

  it("moves a repeat to the back rather than counting it twice", () => {
    installStorage();
    const key = "k";
    recordSeenFragments(key, [choice("s", "a", 3)]);
    recordSeenFragments(key, [choice("s", "b", 3)]);
    recordSeenFragments(key, [choice("s", "a", 3)]);

    const seen = loadSeenFragments(key);
    expect(seen.has("a")).toBe(true);
    // "b" is now the older of the two kept, "a" the newer; both fit in 2.
    expect(seen.has("b")).toBe(true);
    expect(seen.size).toBe(2);
  });

  it("keeps separate slots separate", () => {
    installStorage();
    const key = "k";
    recordSeenFragments(key, [choice("opener", "x", 2), choice("coda", "x", 2)]);
    recordSeenFragments(key, [choice("opener", "y", 2)]);

    const seen = loadSeenFragments(key);
    // opener's pool of 2 keeps 1, so "x" left opener — but coda still holds it.
    expect(seen.has("x")).toBe(true);
    expect(seen.has("y")).toBe(true);
  });

  it("drops the least recently read tale past the cap", () => {
    installStorage();
    for (let i = 0; i < 30; i++) {
      recordSeenFragments(`tale-${i}.6-8.medium`, [choice("opener", `f${i}`, 3)]);
    }
    expect(loadSeenFragments("tale-0.6-8.medium").size).toBe(0);
    expect(loadSeenFragments("tale-29.6-8.medium").size).toBe(1);
  });
});

describe("hostile storage", () => {
  const boom = () => {
    throw new DOMException("denied", "SecurityError");
  };

  it("survives a localStorage getter that throws", () => {
    // Reading `window.localStorage` itself throws when a browser is set to
    // block site data. This runs on the path that tells a story, so an escape
    // here would make bedtime depend on a storage permission.
    vi.stubGlobal("window", {
      get localStorage(): Storage {
        throw new DOMException("denied", "SecurityError");
      },
    });

    expect(() => loadSeenFragments("k")).not.toThrow();
    expect(loadSeenFragments("k").size).toBe(0);
    expect(() => recordSeenFragments("k", [choice("s", "a", 3)])).not.toThrow();
    expect(() => clearSeenFragments()).not.toThrow();
  });

  it("survives getItem, setItem and removeItem throwing", () => {
    installStorage({ getItem: boom, setItem: boom, removeItem: boom });
    expect(loadSeenFragments("k").size).toBe(0);
    expect(() => recordSeenFragments("k", [choice("s", "a", 3)])).not.toThrow();
    expect(() => clearSeenFragments()).not.toThrow();
  });

  it("survives corrupt stored JSON", () => {
    const data = installStorage();
    data.set("btg:seen-fragments:v2", "{not json");
    expect(loadSeenFragments("k").size).toBe(0);
  });

  it("works with no window at all (server or test runner)", () => {
    vi.unstubAllGlobals();
    expect(loadSeenFragments("k").size).toBe(0);
    expect(() => recordSeenFragments("k", [choice("s", "a", 3)])).not.toThrow();
  });
});
