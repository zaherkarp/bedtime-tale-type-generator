import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { importTalePack, loadLibrary, saveTale, TALE_PACK_FORMAT, MAX_TALE_PACK_BYTES, MAX_TALES } from "@/lib/library";

const key = "btg:library:v1";
const tale = {
  taleTypeId: "cinderella", taleTypeLabel: "Cinderella", heroName: "Ada",
  ageBand: "6-8" as const, length: "medium" as const,
  title: "A small light", text: "# A small light\n\nOnce a small light shone.\n",
};
const pack = (tales: unknown[]) => JSON.stringify({ format: TALE_PACK_FORMAT, tales });

describe("device-local tale pack", () => {
  let data: Map<string, string>;
  let setItem: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    data = new Map();
    setItem = vi.fn((k: string, v: string) => { data.set(k, v); });
    vi.stubGlobal("window", { localStorage: { getItem: (k: string) => data.get(k) ?? null, setItem } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("imports ten exact texts, preserves old entries and does not duplicate on retry", () => {
    const [old] = saveTale({ ...tale, text: "Existing bedtime story." });
    const ten = Array.from({length:10}, (_, i) => ({ ...tale, title: "Night " + i, text: "# Night " + i + "\n\nExact body.\n" }));
    const result = importTalePack(pack(ten));
    expect(result.ok).toBe(true);
    if (!result.ok) throw Error(result.reason);
    expect(result.added).toBe(10);
    expect(result.tales.slice(0,10).map(t => t.text)).toEqual(ten.map(t => t.text));
    expect(loadLibrary().at(-1)).toEqual(old);
    expect(new Set(loadLibrary().map(t => t.id)).size).toBe(11);
    const before = data.get(key);
    setItem.mockClear();
    expect(importTalePack(pack(ten))).toMatchObject({ok:true,added:0,skipped:10});
    expect(setItem).not.toHaveBeenCalled();
    expect(data.get(key)).toBe(before);
  });

  it("imports 100 new tales alongside a full legacy library; later saves retain them", () => {
    for (let i = 0; i < 50; i++) saveTale({ ...tale, text: "Legacy " + i });
    const legacy = loadLibrary();
    const hundred = Array.from({length:100}, (_, i) => ({ ...tale, title: "Night " + i, text: "# Night " + i + "\n\nExact story.\n" }));
    expect(importTalePack(pack(hundred))).toMatchObject({ok:true,added:100,skipped:0});
    expect(loadLibrary().slice(0,100).map(t=>t.text)).toEqual(hundred.map(t=>t.text));
    expect(loadLibrary().slice(100)).toEqual(legacy);
    expect(importTalePack(pack(hundred))).toMatchObject({ok:true,added:0,skipped:100});
    saveTale({...tale,text:"Newly generated after bulk import"});
    expect(loadLibrary()).toHaveLength(151);
    expect(loadLibrary().slice(101)).toEqual(legacy);
    expect(loadLibrary().slice(1,101).map(t=>t.text)).toEqual(hundred.map(t=>t.text));
  });

  it("deduplicates within a file and against the existing library", () => {
    saveTale(tale);
    const second = {...tale, text:"Second."};
    expect(importTalePack(pack([tale, second, second]))).toMatchObject({ok:true, added:1,skipped:2});
    expect(loadLibrary()).toHaveLength(2);
  });

  it("rejects a batch that would evict saved stories", () => {
    for (let i = 0; i < MAX_TALES - 1; i++) saveTale({...tale, text:"Old " + i});
    const before = data.get(key);
    expect(importTalePack(pack([tale, {...tale,text:"Second."}]))).toMatchObject({ok:false});
    expect(data.get(key)).toBe(before);
    expect(importTalePack(pack([tale]))).toMatchObject({ok:true,added:1});
    expect(loadLibrary()).toHaveLength(MAX_TALES);
  });

  it.each(["{", "[]", "{}",
    pack([]), pack([tale, null]), pack([{...tale,ageBand:"bad"}]),
    pack([{...tale,title:""}]), pack([{...tale,text:" ".repeat(20)}]),
    pack(Array.from({length: MAX_TALES + 1},()=>tale)),
    "x".repeat(MAX_TALE_PACK_BYTES + 1)])("rejects invalid input without a write (%#)", raw => {
    saveTale(tale);
    const before = data.get(key);
    setItem.mockClear();
    expect(importTalePack(raw)).toMatchObject({ok:false});
    expect(setItem).not.toHaveBeenCalled();
    expect(data.get(key)).toBe(before);
  });

  it("refuses corrupt current library rather than dropping entries", () => {
    data.set(key, JSON.stringify([{id:"bad"}]));
    const before = data.get(key);
    expect(importTalePack(pack([tale]))).toMatchObject({ok:false});
    expect(data.get(key)).toBe(before);
    expect(setItem).not.toHaveBeenCalled();
  });

  it("does not report success when storage writes fail", () => {
    const [old] = saveTale({...tale,text:"Old."});
    setItem.mockImplementationOnce(() => {throw new Error("quota");});
    expect(importTalePack(pack([tale]))).toMatchObject({ok:false});
    expect(loadLibrary()).toEqual([old]);
  });

  it("ignores untrusted extra fields and incoming ids", () => {
    const result = importTalePack(pack([{...tale,id:"something",createdAt:0,unexpected:true}]));
    expect(result.ok).toBe(true);
    if (!result.ok) throw Error(result.reason);
    expect(result.tales[0]).not.toHaveProperty("unexpected");
    expect(result.tales[0].id).not.toBe("something");
    expect(result.tales[0].createdAt).toBeGreaterThan(0);
  });
});
