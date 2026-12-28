"use client";

import { WOODLAND_ADVENTURES } from "@/lib/woodland-adventures";
import ReadyBadge from "@/components/ReadyBadge";

export default function WoodlandAdventurePicker({ onSelect }: { onSelect: (id: string) => void }) {
  return (
    <section aria-labelledby="woodland-heading">
      <h2 id="woodland-heading" className="mb-2 text-center font-serif text-3xl text-starlight sm:text-4xl">
        Woodland adventures
      </h2>
      <p className="mb-6 text-center text-muted">
        Original, gentle mysteries about woodland neighbors helping one another. These adventures are written for ages 6–8.
      </p>
      <ul className="mx-auto grid max-w-xl grid-cols-1 gap-4">
        {WOODLAND_ADVENTURES.map((story) => (
          <li key={story.id}>
            <button
              type="button"
              data-testid={`adventure-${story.id}`}
              onClick={() => onSelect(story.id)}
              className="group flex h-full w-full flex-col rounded-2xl border border-white/10 bg-surface/70 p-5 text-left shadow-lg transition hover:border-amber/50 hover:bg-surface-2/80 focus-visible:border-amber/60"
            >
              <span className="mb-3 flex w-full items-start justify-between gap-2">
                <span className="text-4xl" aria-hidden="true">{story.emoji}</span>
                <ReadyBadge sourceId={story.id} />
              </span>
              <span className="font-serif text-xl text-starlight">{story.title}</span>
              <span className="mt-0.5 text-xs font-medium uppercase tracking-wide text-lavender">
                Original adventure · ages 6–8 · medium
              </span>
              <span className="mt-2 text-sm text-muted">{story.setup}</span>
              <span className="mt-3 flex flex-wrap gap-1.5">
                {story.themes.map((theme) => (
                  <span key={theme} className="rounded-full bg-white/5 px-2 py-0.5 text-xs text-lavender">{theme}</span>
                ))}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
