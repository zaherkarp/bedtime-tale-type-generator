import { describe, expect, it } from "vitest";
import { ATU_TYPE_IDS } from "@/lib/atu-index";
import { FABLE_IDS } from "@/lib/fables";
import { WOODLAND_ADVENTURE_IDS, getWoodlandAdventure } from "@/lib/woodland-adventures";
import { findSource, fingerprintForSource, planForSource } from "@/lib/corpus-source";
import { compareFingerprint } from "@/lib/fingerprint";
import { makeRng } from "@/lib/seed";
import { sourceIdOf, taleRequestSchema, type TaleRequest } from "@/lib/schema";
import { tell } from "@/lib/tell";
import { isReady } from "@/components/ReadyBadge";

const id = "woodland-lantern-ferry";
const input = {
  kind: "woodland-adventure",
  adventureId: id,
  heroName: "Nim",
  // The calm telling now belongs to ages 3-5; 6 and up get the arc, which
  // story-arcs.test.ts covers. The calm prose is stored under 6-8, so these
  // are all served as an inexact match.
  ageBand: "3-5",
  length: "medium",
};

describe("original woodland adventure source", () => {
  it("has distinct original IDs and no collisions with established traditions", () => {
    expect(new Set(WOODLAND_ADVENTURE_IDS).size).toBe(WOODLAND_ADVENTURE_IDS.length);
    for (const sourceId of WOODLAND_ADVENTURE_IDS) {
      expect(ATU_TYPE_IDS).not.toContain(sourceId);
      expect(FABLE_IDS).not.toContain(sourceId);
    }
    expect(findSource(id)?.kind).toBe("woodland-adventure");
    expect(isReady(id)).toBe(true);
    expect(getWoodlandAdventure(id)?.adaptationNotes).toHaveLength(4);
  });

  it("uses a distinct request discriminant and preserves legacy ATU preprocessing", () => {
    const request = taleRequestSchema.parse(input);
    expect(request.kind).toBe("woodland-adventure");
    expect(sourceIdOf(request)).toBe(id);
    expect(taleRequestSchema.safeParse({ ...input, adventureId: "cinderella" }).success).toBe(false);
    expect(taleRequestSchema.safeParse({ ...input, adventureId: "lion-and-the-mouse" }).success).toBe(false);
    expect(taleRequestSchema.safeParse({ ...input, kind: "atu", taleTypeId: id }).success).toBe(false);
    expect(taleRequestSchema.safeParse({ ...input, kind: "fable", fableId: id }).success).toBe(false);
    const legacy = taleRequestSchema.parse({ taleTypeId: "cinderella", heroName: "Nim", ageBand: "6-8", length: "medium" });
    expect(legacy.kind).toBe("atu");
  });

  it("emits every spine once in order, with an adjacent coda and no contradictory place slot", () => {
    const source = findSource(id)!;
    for (let seed = 0; seed < 40; seed++) {
      const plan = planForSource(source, "6-8", "medium", makeRng(seed), "other");
      const ids = plan.slots.map(slot=>slot.id);
      expect(plan.sourceKind).toBe("woodland-adventure");
      expect(ids[0]).toBe("opener");
      expect(ids.filter(x=>x.startsWith("spine:"))).toEqual(["spine:0","spine:1","spine:2","spine:3","spine:4"]);
      expect(ids.slice(-2)).toEqual(["spine:4","coda"]);
      expect(ids).not.toContain("place");
      expect(ids.filter(x=>x.startsWith("expansion:")).length).toBe(2);
    }
  });

  it("assembles 40 real local tellings with complete distinct causal beats and a calm ending", async () => {
    const outputs = new Set<string>();
    const seen = new Set<string>();
    for (let seed = 0; seed < 40; seed++) {
      const result = await tell(taleRequestSchema.parse(input), {nonce:String(seed)});
      expect(result.ok).toBe(true);
      if (!result.ok) throw new Error(result.failure);
      expect(result.exact).toBe(false);
      expect(result.corpusKey).toBe(id+".6-8.medium");
      expect(result.served.sourceKind).toBe("woodland-adventure");
      expect(result.telling.unresolved).toEqual([]);
      expect(result.telling.text).toMatch(/^# Nim and the lantern at the ferry\n/);
      const ids=result.telling.choices.map(c=>c.slotId);
      expect(ids.filter(x=>x.startsWith("spine:"))).toEqual(["spine:0","spine:1","spine:2","spine:3","spine:4"]);
      expect(ids.slice(-2)).toEqual(["spine:4","coda"]);
      const paragraphs=result.telling.text.trim().split(/\n\n/).slice(1);
      expect(paragraphs).toHaveLength(ids.length);
      const at=(slot:string)=>paragraphs[ids.indexOf(slot)];
      // The hero is introduced as somebody, not just named in passing.
      expect(at("opener")).toMatch(/Nim/);
      expect(at("opener")).toMatch(/young (otter|red squirrel|fox)/);
      expect(at("spine:0")).toMatch(/lantern[^.]*dark/i);
      expect(at("spine:1")).toMatch(/dry path/i);
      expect(at("spine:2")).toMatch(/shelter/i);
      expect(at("spine:3")).toMatch(/relit|relight/i);
      expect(at("spine:4")).toMatch(/home/i);
      expect(at("coda")).toMatch(/(?:crossing (?:lantern|light)|steady lantern)/i);
      expect(at("coda")).toMatch(/quiet water|resting river/i);
      expect(result.telling.text.trim()).toMatch(/Goodnight, Nim\.$/);
      expect(result.telling.text).not.toContain("{{");
      const words=paragraphs.join(" ").split(/\s+/).length;
      expect(words).toBeGreaterThanOrEqual(520);
      expect(words).toBeLessThanOrEqual(760);
      outputs.add(result.telling.text);
      for (const choice of result.telling.choices) seen.add(choice.fragmentId);
    }
    expect(outputs.size).toBeGreaterThanOrEqual(30);
    expect(seen.size).toBe(30);
  });

  it("is deterministic, falls back within the source only, and rejects cross-family requests", async () => {
    const request=taleRequestSchema.parse(input);
    const same=await tell(request,{nonce:"same"}), replay=await tell(request,{nonce:"same"});
    expect(same).toEqual(replay);
    const fixedSetting=await tell(taleRequestSchema.parse({...input,setting:"a spaceship",companions:"a purple robot"}),{nonce:"same"});
    expect(fixedSetting).toEqual(same);
    const fallback=await tell(taleRequestSchema.parse({...input,ageBand:"3-5",length:"long"}));
    expect(fallback.ok && !fallback.exact && fallback.corpusKey===id+".6-8.medium").toBe(true);
    const mismatch = { ...input, kind:"fable", fableId:id } as unknown as TaleRequest;
    expect(await tell(mismatch)).toEqual({ok:false,failure:"unknown-source"});
    const reverse = {...input, adventureId:"cinderella"} as TaleRequest;
    expect(await tell(reverse)).toEqual({ok:false,failure:"unknown-source"});
  });

  it("fingerprints the original source identity, beats, atmosphere, themes and safety notes", async () => {
    const result=await tell(taleRequestSchema.parse(input));
    if(!result.ok)throw Error(result.failure);
    const source=findSource(id)!;
    const expected=fingerprintForSource(source,"6-8","medium",[]);
    expect(compareFingerprint(result.served.fingerprint,expected)).toEqual({kind:"match"});
    if(source.kind!=="woodland-adventure")throw Error("unexpected family");
    const revised={...source, adventure:{...source.adventure, adaptationNotes:["changed"]}};
    expect(compareFingerprint(expected,fingerprintForSource(revised,"6-8","medium",[]))).toEqual({kind:"drift",changed:["adaptation"]});
  });
});

describe("winter pantry original story", () => {
  const pantryId="woodland-winter-pantry";
  const pantry=taleRequestSchema.parse({...input,adventureId:pantryId});
  it("selects the pantry independently and never crosses sources even on inexact requests", async () => {
    expect(isReady(pantryId)).toBe(true);
    expect(sourceIdOf(pantry)).toBe(pantryId);
    expect(findSource(pantryId)?.kind).toBe("woodland-adventure");
    const a=await tell(pantry,{nonce:"same"}), b=await tell(pantry,{nonce:"same"});
    expect(a).toEqual(b);
    const ferry=await tell(taleRequestSchema.parse(input),{nonce:"same"});
    expect(a).not.toEqual(ferry);
    const fallback=await tell(taleRequestSchema.parse({...input,adventureId:pantryId,ageBand:"3-5",length:"long"}));
    expect(fallback.ok && !fallback.exact && fallback.corpusKey===pantryId+".6-8.medium").toBe(true);
    expect(await tell({...input, kind:"fable",fableId:pantryId} as unknown as TaleRequest)).toEqual({ok:false,failure:"unknown-source"});
    expect(await tell({...input, kind:"atu",taleTypeId:pantryId} as unknown as TaleRequest)).toEqual({ok:false,failure:"unknown-source"});
  });
  it("assembles 120 complete pantry tales with causal order, family-specific beats and safe resolution",async()=>{
    const outputs=new Set<string>(), seen=new Set<string>();
    for(let seed=0;seed<120;seed++){
      const result=await tell(pantry,{nonce:String(seed)});
      if(!result.ok)throw Error(result.failure);
      expect(result.exact).toBe(false);
      expect(result.corpusKey).toBe(pantryId+".6-8.medium");
      expect(result.served.sourceKind).toBe("woodland-adventure");
      expect(result.telling.unresolved).toEqual([]);
      const ids=result.telling.choices.map(c=>c.slotId);
      expect(ids.filter(x=>x.startsWith("spine:"))).toEqual(["spine:0","spine:1","spine:2","spine:3","spine:4"]);
      expect(ids.slice(-2)).toEqual(["spine:4","coda"]);
      expect(ids).not.toContain("place");
      const text=result.telling.text;
      const paragraphs=text.trim().split(/\n\n/).slice(1);
      const at=(slot:string)=>paragraphs[ids.indexOf(slot)];
      // The hero is introduced as somebody, not just named in passing.
      expect(at("opener")).toMatch(/Nim/);
      expect(at("opener")).toMatch(/young (otter|red squirrel|fox)/);
      expect(text).toMatch(/^# Nim and the winter pantry\n/);
      expect(at("spine:0")).toMatch(/less|small basket|not make enough/);
      expect(at("spine:1")).toMatch(/Felwick.*Aunt Peren/);
      expect(at("spine:2")).toMatch(/carrots.*beans.*potatoes.*thyme/);
      expect(at("spine:3")).toMatch(/adult cooks|adult cook|adults/);
      expect(at("spine:3")).toMatch(/cool/);
      expect(at("spine:4")).toMatch(/every guest|every neighbor|each guest/);
      expect(at("spine:4")).toMatch(/pantry/);
      expect(at("coda")).toMatch(/Goodnight, Nim\.$/);
      expect(text).not.toMatch(/Alderhook|Tessil|Mavren|\{\{/);
      expect(paragraphs.join(" ").split(/\s+/).length).toBeGreaterThanOrEqual(520);
      expect(paragraphs.join(" ").split(/\s+/).length).toBeLessThanOrEqual(760);
      outputs.add(text);
      for(const choice of result.telling.choices)seen.add(choice.fragmentId);
    }
    expect(outputs.size).toBeGreaterThanOrEqual(100);
    expect(seen.size).toBe(30);
  });
});

describe("woven bridge original story", () => {
  const bridgeId="woodland-woven-bridge";
  const bridge=taleRequestSchema.parse({...input,adventureId:bridgeId});
  it("selects the bridge independently and falls back to its own corpus", async () => {
    expect(isReady(bridgeId)).toBe(true);
    expect(sourceIdOf(bridge)).toBe(bridgeId);
    expect(findSource(bridgeId)?.kind).toBe("woodland-adventure");
    const a=await tell(bridge,{nonce:"same"});
    expect(a).toEqual(await tell(bridge,{nonce:"same"}));
    for(const other of ["woodland-lantern-ferry","woodland-winter-pantry"]){
      expect(a).not.toEqual(await tell(taleRequestSchema.parse({...input,adventureId:other}),{nonce:"same"}));
    }
    const fallback=await tell(taleRequestSchema.parse({...input,adventureId:bridgeId,ageBand:"3-5",length:"long"}));
    expect(fallback.ok && !fallback.exact && fallback.corpusKey===bridgeId+".6-8.medium").toBe(true);
    expect(await tell({...input, kind:"fable",fableId:bridgeId} as unknown as TaleRequest)).toEqual({ok:false,failure:"unknown-source"});
  });
  it("assembles 120 bridge tellings with ordered causal beats, safe crossing and calm coda",async()=>{
    const outputs=new Set<string>(), seen=new Set<string>();
    for(let seed=0;seed<120;seed++){
      const result=await tell(bridge,{nonce:String(seed)});
      if(!result.ok)throw Error(result.failure);
      expect(result.exact).toBe(false);
      expect(result.corpusKey).toBe(bridgeId+".6-8.medium");
      expect(result.served.sourceKind).toBe("woodland-adventure");
      expect(result.telling.unresolved).toEqual([]);
      const ids=result.telling.choices.map(c=>c.slotId);
      expect(ids.filter(x=>x.startsWith("spine:"))).toEqual(["spine:0","spine:1","spine:2","spine:3","spine:4"]);
      expect(ids.slice(-2)).toEqual(["spine:4","coda"]);
      expect(ids).not.toContain("place");
      const text=result.telling.text;
      const paragraphs=text.trim().split(/\n\n/).slice(1);
      const at=(slot:string)=>paragraphs[ids.indexOf(slot)];
      // The hero is introduced as somebody, not just named in passing.
      expect(at("opener")).toMatch(/Nim/);
      expect(at("opener")).toMatch(/young (otter|red squirrel|fox)/);
      expect(text).toMatch(/^# Nim and the bridge of woven reeds\n/);
      expect(at("spine:0")).toMatch(/too high|risen over|swollen/);
      expect(at("spine:0")).toMatch(/dry/);
      expect(at("spine:1")).toMatch(/higher path/);
      expect(at("spine:1")).toMatch(/adult/i);
      expect(at("spine:2")).toMatch(/adult builders/i);
      expect(at("spine:2")).toMatch(/dry/);
      expect(at("spine:2")).toMatch(/decorative|decoration/);
      expect(at("spine:3")).toMatch(/settled|quiet/);
      expect(at("spine:3")).toMatch(/checked|inspected/);
      expect(at("spine:3")).toMatch(/adult/i);
      expect(at("spine:4")).toMatch(/paper flowers/i);
      expect(at("spine:4")).toMatch(/painted pebbles/i);
      expect(at("coda")).toMatch(/Goodnight, Nim\.$/);
      expect(text).not.toMatch(/Alderhook|Tessil|Mavren|Brindlewick|Orvella|Felwick|\{\{/);
      expect(paragraphs.join(" ").split(/\s+/).length).toBeGreaterThanOrEqual(520);
      expect(paragraphs.join(" ").split(/\s+/).length).toBeLessThanOrEqual(760);
      outputs.add(text);
      for(const choice of result.telling.choices)seen.add(choice.fragmentId);
    }
    expect(outputs.size).toBeGreaterThanOrEqual(100);
    expect(seen.size).toBe(30);
  });
});

describe("growling village original story", () => {
  const villageId="woodland-growling-village";
  const village=taleRequestSchema.parse({...input,adventureId:villageId});
  it("selects the village independently and falls back to its own corpus", async () => {
    expect(isReady(villageId)).toBe(true);
    expect(sourceIdOf(village)).toBe(villageId);
    expect(findSource(villageId)?.kind).toBe("woodland-adventure");
    const a=await tell(village,{nonce:"same"});
    expect(a).toEqual(await tell(village,{nonce:"same"}));
    for(const other of ["woodland-lantern-ferry","woodland-winter-pantry","woodland-woven-bridge"]){
      expect(a).not.toEqual(await tell(taleRequestSchema.parse({...input,adventureId:other}),{nonce:"same"}));
    }
    const fallback=await tell(taleRequestSchema.parse({...input,adventureId:villageId,length:"long"}));
    expect(fallback.ok && !fallback.exact && fallback.corpusKey===villageId+".6-8.medium").toBe(true);
    expect(await tell({...input, kind:"fable",fableId:villageId} as unknown as TaleRequest)).toEqual({ok:false,failure:"unknown-source"});
  });
  it("assembles 120 village tellings with ordered causal beats, adults at the spring and a calm coda",async()=>{
    const outputs=new Set<string>(), seen=new Set<string>();
    for(let seed=0;seed<120;seed++){
      const result=await tell(village,{nonce:String(seed)});
      if(!result.ok)throw Error(result.failure);
      expect(result.exact).toBe(false);
      expect(result.corpusKey).toBe(villageId+".6-8.medium");
      expect(result.served.sourceKind).toBe("woodland-adventure");
      expect(result.telling.unresolved).toEqual([]);
      const ids=result.telling.choices.map(c=>c.slotId);
      expect(ids.filter(x=>x.startsWith("spine:"))).toEqual(["spine:0","spine:1","spine:2","spine:3","spine:4"]);
      expect(ids.slice(-2)).toEqual(["spine:4","coda"]);
      expect(ids).not.toContain("place");
      const text=result.telling.text;
      const paragraphs=text.trim().split(/\n\n/).slice(1);
      const at=(slot:string)=>paragraphs[ids.indexOf(slot)];
      // The hero is introduced as somebody, not just named in passing.
      expect(at("opener")).toMatch(/Nim/);
      expect(at("opener")).toMatch(/young pine marten/);
      expect(text).toMatch(/^# Nim and the village that growled\n/);
      expect(at("spine:0")).toMatch(/Grrrm/);
      expect(at("spine:0")).toMatch(/Dunnet/);
      expect(at("spine:1")).toMatch(/Plum the toad/);
      expect(at("spine:2")).toMatch(/spring/);
      expect(at("spine:2")).toMatch(/leaves/);
      // Clearing the spring is adult work, watched from a dry seat.
      expect(at("spine:3")).toMatch(/grown-up/i);
      expect(at("spine:3")).toMatch(/dry (bench|seat)/);
      expect(at("spine:3")).toMatch(/hum/);
      expect(at("spine:4")).toMatch(/fountain/);
      expect(at("spine:4")).toMatch(/home/);
      expect(at("coda")).toMatch(/Goodnight, Nim\.$/);
      expect(text).not.toMatch(/Alderhook|Tessil|Mavren|Brindlewick|Orvella|Felwick|Larkfen|Elset|Ruvin|\{\{/);
      // The beast belongs to the arc for ages 6 and up, never to the calm telling.
      expect(text).not.toMatch(/beast/i);
      const words=paragraphs.join(" ").split(/\s+/).length;
      expect(words).toBeGreaterThanOrEqual(520);
      expect(words).toBeLessThanOrEqual(760);
      outputs.add(text);
      for(const choice of result.telling.choices)seen.add(choice.fragmentId);
    }
    expect(outputs.size).toBeGreaterThanOrEqual(100);
    expect(seen.size).toBe(30);
  });
});
