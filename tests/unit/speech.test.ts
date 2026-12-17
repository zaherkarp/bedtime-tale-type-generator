import { afterEach, expect, it, vi } from "vitest";
import { speak } from "@/lib/speech";

afterEach(() => vi.unstubAllGlobals());

it("wires error and completion before the engine starts the utterance", () => {
  class FakeUtterance {
    rate = 1;
    pitch = 1;
    onend?: () => void;
    onerror?: () => void;
    constructor(readonly text: string) {}
  }

  const cancel = vi.fn();
  const engine = vi.fn((utterance: FakeUtterance) => utterance.onerror?.());
  const onError = vi.fn();
  const onEnd = vi.fn();
  vi.stubGlobal("SpeechSynthesisUtterance", FakeUtterance);
  vi.stubGlobal("window", {
    SpeechSynthesisUtterance: FakeUtterance,
    speechSynthesis: { cancel, speak: engine },
  });

  const utterance = speak("A quiet story.", { onEnd, onError });
  expect(cancel).toHaveBeenCalledOnce();
  expect(engine).toHaveBeenCalledWith(utterance);
  expect(onError).toHaveBeenCalledOnce();
  expect(onEnd).not.toHaveBeenCalled();
  expect(utterance?.onend).toBe(onEnd);
});
