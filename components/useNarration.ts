"use client";

import { useEffect, useRef, useState } from "react";
import { cancelSpeech, speak } from "@/lib/speech";

/** One utterance owns the UI state; delayed browser events from earlier
 * utterances must not stop a retry or a new reading. */
export function useNarration() {
  const [speaking, setSpeaking] = useState(false);
  const generation = useRef(0);
  const active = useRef(false);

  useEffect(() => () => {
    const wasActive = active.current;
    ++generation.current;
    active.current = false;
    if (wasActive) cancelSpeech();
  }, []);

  function stopNarration() {
    if (!active.current) return;
    ++generation.current;
    active.current = false;
    setSpeaking(false);
    cancelSpeech();
  }

  function toggleNarration(text: string) {
    if (active.current) {
      stopNarration();
      return;
    }
    const id = ++generation.current;
    active.current = true;
    setSpeaking(true);

    const finish = () => {
      if (id !== generation.current) return;
      ++generation.current;
      active.current = false;
      setSpeaking(false);
    };
    try {
      if (!speak(text, { onEnd: finish, onError: finish })) finish();
    } catch {
      // Some engines throw synchronously rather than emit an error event.
      finish();
    }
  }

  return { speaking, toggleNarration, stopNarration };
}
