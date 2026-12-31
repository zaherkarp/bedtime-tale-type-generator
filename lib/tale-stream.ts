/**
 * Deliver an assembled tale to the UI, a paragraph at a time.
 *
 * This file used to be an NDJSON client for `/api/tale`. There is no API now:
 * the story is assembled locally by `lib/tell.ts` and this is the adapter that
 * hands it to the same callbacks the page already listens on, so the reveal,
 * the stop button and the error copy all keep working unchanged.
 *
 * **Why pace the reveal at all**, when the text is finished before the first
 * word appears: a story that lands in one frame has no reading pace, and the
 * page's whole design — progressive reveal, a stop control, text arriving as if
 * spoken — was built around a story that arrives over time. The pacing here is
 * presentational and openly artificial; it is not pretending to be latency. It
 * can be switched off with `paragraphDelayMs: 0`, which is what the tests do.
 *
 * The alternative considered and rejected: render the whole tale at once and
 * drop the stop button. That is simpler and more honest about the mechanism,
 * but it reads worse at bedtime, which is the only thing this app is for.
 */

import { tell, type TellFailure } from "./tell.ts";
import { loadSeenFragments, recordSeenFragments } from "./seen-fragments.ts";
import type { TaleRequest } from "./schema";
import type { StoryMode } from "./story-mode.ts";

export type TaleErrorCode =
  /** The request did not validate. Should not happen from our own form. */
  | "invalid"
  /** No corpus has been baked for this tale yet. */
  | "unbaked"
  /** The tale id is in neither registry. */
  | "unknown-source"
  /** The corpus chunk could not be fetched, or had a hole in it. */
  | "load-failed"
  | "unknown";

export interface StreamCallbacks {
  onDelta: (text: string) => void;
  onDone: () => void;
  onError: (code: TaleErrorCode) => void;
  /**
   * Called once, before any delta, when the corpus serving this tale is not the
   * requested age band and length. Carries what was actually served, so the
   * page can name it rather than assume which variants exist.
   */
  onInexact?: (served: { ageBand: string; length: string; mode: StoryMode }) => void;
}

/** Friendly, child-appropriate copy for each error code. */
export const ERROR_MESSAGES: Record<TaleErrorCode, string> = {
  invalid: "Something in the story details needs a tweak. Please check and try again.",
  unbaked:
    "This tale type is in the catalogue, but its storybook hasn't been written yet. " +
    "Try one of the tales marked as ready.",
  "unknown-source": "We couldn't find that tale. Please pick one from the list.",
  "load-failed":
    "We couldn't open that storybook. Please check your connection and try again.",
  unknown: "Something unexpected happened. Please try again.",
};

const FAILURE_CODES: Record<TellFailure, TaleErrorCode> = {
  unbaked: "unbaked",
  "unknown-source": "unknown-source",
  "load-failed": "load-failed",
};

export interface StreamOptions {
  /**
   * Milliseconds between paragraphs. Presentational only; see the file comment.
   * Zero reveals the whole tale in one delta.
   */
  paragraphDelayMs?: number;
  /** Distinguishes repeat tellings of an identical request. */
  nonce?: string;
}

const DEFAULT_PARAGRAPH_DELAY_MS = 220;

/**
 * Assemble a tale and drive it into the callbacks.
 *
 * Aborting via `signal` resolves quietly without calling `onError`, matching
 * the old network client: the page aborts on "another one, please" and on
 * unmount, and neither is an error a parent should see.
 */
export async function streamTale(
  request: TaleRequest,
  callbacks: StreamCallbacks,
  signal?: AbortSignal,
  options: StreamOptions = {},
): Promise<void> {
  const delay = options.paragraphDelayMs ?? DEFAULT_PARAGRAPH_DELAY_MS;

  let result;
  try {
    // The corpus key is not known until the corpus is chosen (an unbaked age
    // band falls back to another variant), so the history is read against the
    // key the request would resolve to and re-keyed by what actually answered.
    result = await tell(request, {
      used: (key) => loadSeenFragments(key),
      nonce: options.nonce,
    });
  } catch {
    if (signal?.aborted) return;
    callbacks.onError("unknown");
    return;
  }

  if (signal?.aborted) return;

  if (!result.ok) {
    callbacks.onError(FAILURE_CODES[result.failure]);
    return;
  }

  if (!result.exact) {
    callbacks.onInexact?.({
      ageBand: result.served.ageBand,
      length: result.served.length,
      mode: result.served.mode ?? "wind-down",
    });
  }

  // Remember the paragraphs now rather than at the end, so a parent who stops
  // halfway still does not see those same paragraphs first next time. Keyed by
  // the corpus that answered: fragment ids are only unique within a corpus
  // (the three shipped ones share 35 of them), so a flat history would make
  // reading one tale mark another tale's paragraphs as already seen.
  recordSeenFragments(result.corpusKey, result.telling.choices);

  const blocks = splitForReveal(result.telling.text);

  for (let i = 0; i < blocks.length; i++) {
    if (signal?.aborted) return;
    callbacks.onDelta(i === 0 ? blocks[i] : `\n\n${blocks[i]}`);
    if (delay > 0 && i < blocks.length - 1) {
      const slept = await sleep(delay, signal);
      if (!slept) return;
    }
  }

  if (signal?.aborted) return;
  callbacks.onDone();
}

/**
 * Split the markdown into reveal units: the H1 title, then each paragraph.
 *
 * The title goes out with the first paragraph rather than alone, because a
 * heading on its own above empty space reads as a loading state.
 */
function splitForReveal(text: string): string[] {
  const blocks = text
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter((b) => b.length > 0);

  if (blocks.length > 1 && blocks[0].startsWith("# ")) {
    return [`${blocks[0]}\n\n${blocks[1]}`, ...blocks.slice(2)];
  }
  return blocks;
}

/** Resolves true after `ms`, or false as soon as `signal` aborts. */
function sleep(ms: number, signal?: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve(false);
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve(true);
    }, ms);
    function onAbort() {
      clearTimeout(timer);
      resolve(false);
    }
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}
