import type { StoryMode } from "@/lib/story-mode";

/**
 * The app's name, which is not true for everybody.
 *
 * Ages six and up get a story with a real arc instead of a wind-down, so
 * "Bedtime" is crossed out for them. Most screen readers skip strikethrough,
 * so hidden text carries the joke for anyone who cannot see the line.
 */
export default function BrandTitle({ mode }: { mode: StoryMode }) {
  if (mode === "wind-down") return <span data-testid="brand-title">🌙 Bedtime Tales</span>;
  return (
    <span data-testid="brand-title" data-mode="arc">
      🌙{" "}
      <span className="sr-only">Not </span>
      <s className="decoration-amber decoration-2">Bedtime</s> Tales
    </span>
  );
}
