"use client";

import { useLayoutEffect, useState } from "react";
import Link from "next/link";
import StoryArticle from "@/components/StoryArticle";
import ReadingControls, { useReadingPrefs, useWakeLock } from "@/components/ReadingControls";
import { BTN_SECONDARY } from "@/components/ui";
import { useNarration } from "@/components/useNarration";
import { importTalePack, TALE_PACK_FORMAT } from "@/lib/library";
import { READY_GROUPS, READY_STORY_COUNT, type ReadyStory } from "@/lib/ready-stories";
import { isSpeechSupported } from "@/lib/speech";
import { parseStory } from "@/lib/story";

export default function CollectionPage() {
  const [group, setGroup] = useState("all");
  const [selected, setSelected] = useState<ReadyStory | null>(null);
  const groups = READY_GROUPS.filter((g) => group === "all" || group === g.id);
  if (selected) return <CollectionReader tale={selected} onBack={() => setSelected(null)} />;

  return (
    <div className="page-shell mx-auto flex min-h-dvh max-w-3xl flex-col">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <Link href="/" className="font-serif text-lg text-starlight hover:text-amber-soft">🌙 Bedtime Tales</Link>
        <Link href="/library/" className="rounded-lg px-3 py-2 text-sm text-lavender hover:bg-surface/60">My Library</Link>
      </header>
      <main className="flex-1">
        <h1 className="mb-2 font-serif text-3xl text-starlight">Ready-to-read stories</h1>
        <p className="mb-6 text-muted">{READY_STORY_COUNT} generated bedtime tales, ready to read or listen to. No setup required.</p>
        <label htmlFor="collection-filter" className="block font-medium text-starlight">Choose a story type</label>
        <select id="collection-filter" value={group} onChange={(e) => setGroup(e.target.value)}
          className="mb-8 mt-2 w-full rounded-lg border border-white/15 bg-surface px-3 py-3 text-starlight sm:max-w-sm">
          <option value="all">All {READY_STORY_COUNT} stories</option>
          {READY_GROUPS.map((g) => <option key={g.id} value={g.id}>{g.label} ({g.stories.length})</option>)}
        </select>
        {groups.map((g) => (
          <section key={g.id} className="mb-8" aria-labelledby={`${g.id}-heading`}>
            <h2 id={`${g.id}-heading`} className="mb-3 font-serif text-xl text-starlight">{g.label} <span className="font-sans text-sm text-muted">· {g.stories.length}</span></h2>
            <ul className="divide-y divide-white/10 rounded-xl border border-white/10 bg-surface/40">
              {g.stories.map((tale, i) => (
                <li key={tale.id}>
                  <button type="button" data-testid={`collection-read-${tale.id}`} onClick={() => setSelected(tale)}
                    className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left text-starlight hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber">
                    <span>{tale.title}</span><span className="shrink-0 text-xs text-muted">#{i + 1} <span aria-hidden>›</span></span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </main>
    </div>
  );
}

function CollectionReader({ tale, onBack }: { tale: ReadyStory; onBack: () => void }) {
  const { speaking, toggleNarration } = useNarration();
  const { prefs, update } = useReadingPrefs();
  const { title, body } = parseStory(tale.text);
  const [saveStatus, setSaveStatus] = useState("");
  useWakeLock(speaking);

  // The list and reader share a route. Reset after the reader mounts, before
  // paint, so selecting a late story never starts near its end.
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [tale.id]);

  function save() {
    // Use the safe, deduplicating importer for one explicitly selected tale.
    // Never auto-populate, evict, or modify a visitor's existing library.
    const result = importTalePack(JSON.stringify({ format: TALE_PACK_FORMAT, tales: [tale] }));
    setSaveStatus(result.ok ? (result.added ? "Saved to My Library." : "Already in My Library.") : result.reason);
  }

  return (
    <div className="page-shell mx-auto flex min-h-dvh max-w-2xl flex-col">
      <div className="no-print mb-4 flex items-center justify-between gap-3">
        <button type="button" onClick={onBack} className="rounded-lg px-2 py-2 text-sm text-lavender hover:underline">← Back to stories</button>
        <ReadingControls prefs={prefs} update={update} />
      </div>
      <StoryArticle title={title || tale.title} body={body} />
      <div className="no-print mt-6 grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:justify-center">
        {isSpeechSupported() && (
          <button type="button" onClick={() => toggleNarration([title, body].filter(Boolean).join(". "))}
            aria-pressed={speaking} className={`${BTN_SECONDARY} col-span-2 sm:col-span-1`}>{speaking ? "Stop reading" : "Read aloud"}</button>
        )}
        <button type="button" onClick={save} className={BTN_SECONDARY}>Save to My Library</button>
        <button type="button" onClick={() => window.print()} className={BTN_SECONDARY}>Print</button>
      </div>
      <p role="status" className="no-print mt-2 text-center text-sm text-lavender">{saveStatus}</p>
    </div>
  );
}
