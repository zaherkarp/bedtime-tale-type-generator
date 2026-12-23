import Link from "next/link";
import { ORIGINAL_TALE_TYPE_SUMMARIES } from "@/lib/tale-types-catalogue";
import { ATU_INDEX } from "@/lib/atu-index";
import ReadyBadge, { isReady, readyFirst } from "@/components/ReadyBadge";

/**
 * The featured twelve, tellable ones first.
 *
 * Hoisted out of the component because both inputs are build-time constants:
 * the catalogue is a frozen array and `BAKED_SOURCE_IDS` is derived from the
 * generated registry at module load. Sorting on every render would recompute an
 * answer that cannot change, and a `useMemo` would add a dependency array that
 * documents a reactivity this value does not have.
 */
const FEATURED_READY_FIRST = readyFirst(
  ORIGINAL_TALE_TYPE_SUMMARIES,
  (tale) => tale.id,
);

/**
 * How many of the cards *on this screen* can be told.
 *
 * Counted over the featured twelve rather than taken from `BAKED_SOURCE_IDS`,
 * which is the whole build and includes the fable corpus. Saying "3 of them"
 * above a grid of folktales containing two tellable cards would be a smaller
 * lie than the one this feature removes, but it would still be a lie.
 */
const READY_FEATURED = FEATURED_READY_FIRST.filter((t) => isReady(t.id)).length;

export default function TaleTypePicker({
  onSelect,
}: {
  onSelect: (taleTypeId: string) => void;
}) {
  return (
    <section aria-labelledby="picker-heading">
      <h2
        id="picker-heading"
        className="mb-2 text-center font-serif text-3xl text-starlight sm:text-4xl"
      >
        What kind of tale tonight?
      </h2>
      <p className="mb-2 text-center text-muted">
        Pick a classic tale type to begin — each one a real pattern from the
        Aarne–Thompson–Uther folktale index.
      </p>
      {/*
        The count is stated on the first screen rather than discovered on tap.
        A parent choosing at bedtime is deciding how much patience to spend, and
        "some of these do not work yet" is information they need before they
        invest a child's name and a setting in one of them.
      */}
      <p className="mb-8 text-center text-sm text-muted" data-testid="readiness-summary">
        {READY_FEATURED} of these {FEATURED_READY_FIRST.length} are written and
        ready to tell offline tonight. The rest are in the index, waiting to be
        written.
      </p>

      {/*
        The first screen shows twelve, not all sixty-two. This grid is a first
        choice, not an index — sixty-two cards is a wall to scroll past on a
        phone at bedtime, and everything else is one tap away below.
      */}
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {FEATURED_READY_FIRST.map((tale) => (
          <li key={tale.id}>
            <button
              type="button"
              data-testid={`tale-type-${tale.id}`}
              onClick={() => onSelect(tale.id)}
              className="group flex h-full w-full flex-col rounded-2xl border border-white/10 bg-surface/70 p-5 text-left shadow-lg transition hover:-translate-y-0.5 hover:border-amber/50 hover:bg-surface-2/80 focus-visible:border-amber/60"
            >
              <span className="mb-3 flex items-start justify-between gap-2">
                <span className="text-4xl" aria-hidden="true">
                  {tale.emoji}
                </span>
                <ReadyBadge sourceId={tale.id} />
              </span>
              <span className="font-serif text-xl text-starlight">
                {tale.label}
              </span>
              <span className="mt-0.5 text-xs font-medium uppercase tracking-wide text-lavender">
                {tale.atuNumber} · {tale.category}
              </span>
              <span className="mt-1 text-sm text-muted">{tale.tagline}</span>
            </button>
          </li>
        ))}
      </ul>

      <div className="mt-8 text-center">
        <Link
          href="/browse"
          data-testid="browse-link"
          className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-surface/60 px-5 py-3 text-sm text-lavender transition hover:border-amber/50 hover:bg-surface-2/80"
        >
          Browse all {ATU_INDEX.length} tale types →
        </Link>
      </div>
    </section>
  );
}
