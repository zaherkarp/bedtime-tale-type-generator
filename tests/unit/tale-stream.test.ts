import { afterEach, describe, expect, it, vi } from "vitest";

import { ATU_TYPE_IDS } from "../../lib/atu-index";
import { BAKED_SOURCE_IDS } from "../../lib/corpus-store";
import type { TaleRequest } from "../../lib/schema";
import { loadSeenFragments } from "../../lib/seen-fragments";
import { ERROR_MESSAGES, streamTale, type TaleErrorCode } from "../../lib/tale-stream";

/** A minimal localStorage, so the read history is exercised rather than skipped. */
function installStorage() {
  const data = new Map<string, string>();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

function request(over: Partial<Record<string, unknown>> = {}) {
  return {
    kind: "atu",
    taleTypeId: "cinderella",
    heroName: "Amara",
    ageBand: "6-8",
    length: "medium",
    ...over,
  } as TaleRequest;
}

function callbacks() {
  return {
    onDelta: vi.fn(),
    onDone: vi.fn(),
    onError: vi.fn(),
    onInexact: vi.fn(),
  };
}

/** Reveal pacing off: these assert delivery, not presentation. */
const instant = { paragraphDelayMs: 0 };

const UNBAKED_ATU_ID = ATU_TYPE_IDS.find((id) => !BAKED_SOURCE_IDS.has(id))!;

describe("streamTale", () => {
  it("delivers the whole tale across deltas and finishes", async () => {
    const cb = callbacks();
    await streamTale(request(), cb, undefined, instant);

    expect(cb.onError).not.toHaveBeenCalled();
    expect(cb.onDone).toHaveBeenCalledTimes(1);
    expect(cb.onDelta.mock.calls.length).toBeGreaterThan(1);

    // What the page accumulates must be a whole, well-formed story.
    const assembled = cb.onDelta.mock.calls.map(([text]) => text).join("");
    expect(assembled).toMatch(/^#\s+\S/);
    expect(assembled).not.toMatch(/\{\{|\}\}/);
    expect(assembled.split(/\n\s*\n/).length).toBeGreaterThan(5);
  });

  it("keeps the title with the first paragraph", async () => {
    // A heading alone in the first delta renders as an empty loading state.
    const cb = callbacks();
    await streamTale(request(), cb, undefined, instant);
    const first = cb.onDelta.mock.calls[0][0] as string;
    expect(first).toMatch(/^#\s+.+\n\n\S/);
  });

  it("reports an unbaked tale with readable copy", async () => {
    const cb = callbacks();
    await streamTale(request({ taleTypeId: UNBAKED_ATU_ID }), cb, undefined, instant);

    expect(cb.onDelta).not.toHaveBeenCalled();
    expect(cb.onDone).not.toHaveBeenCalled();
    expect(cb.onError).toHaveBeenCalledWith("unbaked");
    expect(ERROR_MESSAGES.unbaked).toMatch(/\S/);
  });

  it("announces a telling served from another age band or length", async () => {
    const cb = callbacks();
    await streamTale(
      request({ ageBand: "9-12", length: "long" }),
      cb,
      undefined,
      instant,
    );
    expect(cb.onInexact).toHaveBeenCalledWith({ ageBand: "9-12", length: "medium", mode: "arc" });
    expect(cb.onDone).toHaveBeenCalledTimes(1);
  });

  it("does not announce anything for an exact match", async () => {
    const cb = callbacks();
    await streamTale(request(), cb, undefined, instant);
    expect(cb.onInexact).not.toHaveBeenCalled();
  });

  it("resolves quietly when aborted before it starts", async () => {
    // The page aborts on unmount and on "another one, please". Neither is an
    // error a parent should ever be shown.
    const controller = new AbortController();
    controller.abort();
    const cb = callbacks();
    await streamTale(request(), cb, controller.signal, instant);

    expect(cb.onError).not.toHaveBeenCalled();
    expect(cb.onDone).not.toHaveBeenCalled();
    expect(cb.onDelta).not.toHaveBeenCalled();
  });

  it("stops mid-reveal when aborted, without erroring", async () => {
    const controller = new AbortController();
    const cb = callbacks();
    cb.onDelta.mockImplementation(() => {
      // Abort as soon as the first paragraph lands, as the stop button does.
      controller.abort();
    });

    await streamTale(request(), cb, controller.signal, { paragraphDelayMs: 5 });

    expect(cb.onDelta).toHaveBeenCalledTimes(1);
    expect(cb.onDone).not.toHaveBeenCalled();
    expect(cb.onError).not.toHaveBeenCalled();
  });

  it("records its paragraphs against the corpus that answered", async () => {
    installStorage();
    await streamTale(request(), callbacks(), undefined, instant);

    expect(loadSeenFragments("cinderella.6-8.medium.arc").size).toBeGreaterThan(0);
    // Not against another tale's corpus: the ids overlap heavily between the
    // shipped corpora, so a flat history would mark this one read too.
    expect(loadSeenFragments("the-gingerbread-man.6-8.medium.arc").size).toBe(0);
  });

  it("records against the corpus served, not the one requested", async () => {
    installStorage();
    await streamTale(
      request({ ageBand: "9-12", length: "long" }),
      callbacks(),
      undefined,
      instant,
    );

    // The fallback served the 9-12/medium arc, so that is what must be remembered —
    // keying by the request would build a history no telling ever reads.
    expect(loadSeenFragments("cinderella.9-12.medium.arc").size).toBeGreaterThan(0);
    expect(loadSeenFragments("cinderella.9-12.long.arc").size).toBe(0);
  });

  it("still tells a story when storage is blocked", async () => {
    vi.stubGlobal("window", {
      get localStorage(): Storage {
        throw new DOMException("denied", "SecurityError");
      },
    });

    const cb = callbacks();
    await streamTale(request(), cb, undefined, instant);
    expect(cb.onError).not.toHaveBeenCalled();
    expect(cb.onDone).toHaveBeenCalledTimes(1);
  });

  it("has copy for every error code", () => {
    const codes: TaleErrorCode[] = [
      "invalid",
      "unbaked",
      "unknown-source",
      "load-failed",
      "unknown",
    ];
    for (const code of codes) {
      expect(ERROR_MESSAGES[code]).toMatch(/\S/);
    }
  });
});
