/**
 * Which kind of story a listener gets.
 *
 * The app began with one idea: every tale decelerates into sleep. A ten year
 * old reader reported, fairly, that such a story has no dramatic arc. That is
 * the design working, for the wrong listener. So there are now two models:
 *
 * - "wind-down": low stakes, falling tension, ends in goodnight. Ages 3-5.
 * - "arc": a named hero who wants something, gets it wrong, and has to put it
 *   right. Tension rises to a climax and the story ends resolved, not asleep.
 *   Ages 6-8 and 9-12. See `lib/story-arcs.ts`.
 *
 * Every caller asks this function rather than testing age bands itself, so
 * moving a band between models is a one-line change.
 */
import type { AgeBand } from "./tale-types.ts";

export type StoryMode = "wind-down" | "arc";

const MODE_BY_AGE: Readonly<Record<AgeBand, StoryMode>> = {
  "3-5": "wind-down",
  "6-8": "arc",
  "9-12": "arc",
};

/** An unrecognised band gets the gentler model, which is the safe default. */
export function storyModeFor(ageBand: string): StoryMode {
  return MODE_BY_AGE[ageBand as AgeBand] ?? "wind-down";
}
