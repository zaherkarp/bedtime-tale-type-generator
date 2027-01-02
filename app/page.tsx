"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import TaleTypePicker from "@/components/TaleTypePicker";
import FablePicker from "@/components/FablePicker";
import WoodlandAdventurePicker from "@/components/WoodlandAdventurePicker";
import BrandTitle from "@/components/BrandTitle";
import StoryForm from "@/components/StoryForm";
import StoryView, { type StoryStatus } from "@/components/StoryView";
import type { StorySource, TaleRequest } from "@/lib/schema";
import { sourceIdOf } from "@/lib/schema";
import { getFable, FABLE_IDS } from "@/lib/fables";
import { getWoodlandAdventure, WOODLAND_ADVENTURE_IDS } from "@/lib/woodland-adventures";
import { getAtuEntry, ATU_TYPE_IDS } from "@/lib/atu-index";
import { getStoryArc } from "@/lib/story-arcs";
import { storyModeFor, type StoryMode } from "@/lib/story-mode";
import type { AgeBand } from "@/lib/tale-types";
import { parseStory } from "@/lib/story";
import { saveTale } from "@/lib/library";
import {
  streamTale,
  ERROR_MESSAGES,
  type TaleErrorCode,
} from "@/lib/tale-stream";

type Step = "pick" | "form" | "story";

/** One door per source family. */
type Family = "folktale" | "fable" | "woodland-adventure";

export default function Home() {
  const [step, setStep] = useState<Step>("pick");
  const [family, setFamily] = useState<Family>("folktale");
  const [source, setSource] = useState<StorySource | null>(null);
  const [request, setRequest] = useState<TaleRequest | null>(null);

  /**
   * Who is listening. It lives here rather than in the form because the header
   * depends on it too, and so that going back to pick another tale keeps it.
   */
  const [ageBand, setAgeBand] = useState<AgeBand>("6-8");

  const [raw, setRaw] = useState("");
  const [status, setStatus] = useState<StoryStatus>("streaming");
  const [errorCode, setErrorCode] = useState<TaleErrorCode | null>(null);
  /**
   * True when the corpus that answered is not the requested age band and
   * length. Said out loud rather than hidden: the tale is right, its size is
   * not. See `lib/corpus-store.ts`.
   */
  const [inexact, setInexact] = useState<{ ageBand: string; length: string; mode: StoryMode } | null>(
    null,
  );
  const [saved, setSaved] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  /**
   * Bumped on every telling, so an identical request told twice is a different
   * story. Assembly is deterministic in its seed, and the seed is a hash of the
   * request, so without this "another one, please" would hand back the same
   * tale. See `lib/tell.ts`.
   */
  const nonceRef = useRef(0);

  // Deep-link support: /?type=<id> preselects a tale type and jumps to the form,
  // so the "Browse all tale types" catalogue can hand off to the generator.
  // /?fable=<id> does the same for the fable corpus. `type` keeps its original
  // meaning, so every link ever shared or bookmarked still lands where it did.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const type = params.get("type");
    const fable = params.get("fable");
    const adventure = params.get("adventure");
    /* eslint-disable react-hooks/set-state-in-effect */
    if (type && ATU_TYPE_IDS.includes(type)) {
      setSource({ kind: "atu", id: type });
      setStep("form");
    } else if (fable && FABLE_IDS.includes(fable)) {
      setFamily("fable");
      setSource({ kind: "fable", id: fable });
      setStep("form");
    } else if (adventure && WOODLAND_ADVENTURE_IDS.includes(adventure)) {
      setFamily("woodland-adventure");
      setSource({ kind: "woodland-adventure", id: adventure });
      setStep("form");
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  function generate(req: TaleRequest) {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setRequest(req);
    setRaw("");
    setStatus("streaming");
    setErrorCode(null);
    setInexact(null);
    setSaved(false);
    setStep("story");

    nonceRef.current += 1;

    void streamTale(
      req,
      {
        onDelta: (text) => setRaw((prev) => prev + text),
        onDone: () => setStatus("done"),
        onError: (code) => {
          setErrorCode(code);
          setStatus("error");
        },
        onInexact: (served) => setInexact(served),
      },
      controller.signal,
      { nonce: String(nonceRef.current) },
    );
  }

  function handleStop() {
    abortRef.current?.abort();
    setStatus((s) => (s === "streaming" ? "done" : s));
  }

  function handleSave() {
    if (!request || saved) return;
    const { title, body } = parseStory(raw);
    // Saved tales keep the one `taleTypeId` field they have always had; for a
    // fable it holds the fable id. The library only ever uses it to look up a
    // label and an emoji, and both lookups already tolerate a miss.
    const sourceId = sourceIdOf(request);
    const typeLabel =
      (request.kind === "fable"
        ? getFable(request.fableId)?.title
        : request.kind === "woodland-adventure"
          ? getWoodlandAdventure(request.adventureId)?.title
          : getAtuEntry(request.taleTypeId)?.title) ?? "Bedtime tale";
    const finalTitle = title || `${request.heroName}'s ${typeLabel}`;
    saveTale({
      taleTypeId: sourceId,
      taleTypeLabel: typeLabel,
      heroName: request.heroName,
      ageBand: request.ageBand as never,
      length: request.length as never,
      title: finalTitle,
      text: body ? `# ${finalTitle}\n\n${body}` : raw,
    });
    setSaved(true);
  }

  function handleNew() {
    abortRef.current?.abort();
    setStep("pick");
    setSource(null);
    setRequest(null);
    setRaw("");
    setSaved(false);
  }

  // On the first screen nobody has said who is listening, so the name stays
  // whole. After that it follows the story actually on screen: a tale that had
  // to fall back to its calm telling is a bedtime story and must not deny it.
  const mode: StoryMode =
    step === "pick" ? "wind-down" : step === "story" && inexact ? inexact.mode : storyModeFor(ageBand);

  return (
    <div className="page-shell mx-auto flex min-h-dvh max-w-5xl flex-col">
      <header className="no-print mb-8 flex items-center justify-between gap-3">
        <button
          type="button"
          data-testid="home-button"
          onClick={handleNew}
          className="font-serif text-lg text-starlight transition hover:text-amber-soft sm:text-xl"
        >
          <BrandTitle mode={mode} />
        </button>
        <Link
          href="/library"
          data-testid="library-link"
          className="rounded-lg px-3 py-2 text-sm text-lavender hover:bg-surface/60"
        >
          My Library
        </Link>
      </header>

      <main className="flex-1">
        {step === "pick" && (
          <>
            <Link href="/collection/" className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-surface/50 px-4 py-3 text-starlight hover:bg-surface-2">
              <span><span className="block font-serif text-lg">Ready-to-read stories</span><span className="block text-sm text-muted">Browse 110 tales without generating one.</span></span>
              <span aria-hidden className="text-lavender">›</span>
            </Link>
            {/*
              One door per family, all leading to the same form;
              each uses its own distinct source catalogue.
            */}
            <div
              role="group"
              aria-label="What kind of story tonight?"
              className="mx-auto mb-8 grid max-w-xl grid-cols-3 gap-2 rounded-2xl border border-white/10 bg-surface/50 p-1.5"
            >
              <FamilyTab
                active={family === "folktale"}
                testId="family-folktale"
                onClick={() => setFamily("folktale")}
              >
                Folktale
              </FamilyTab>
              <FamilyTab
                active={family === "fable"}
                testId="family-fable"
                onClick={() => setFamily("fable")}
              >
                Fable &amp; wisdom tale
              </FamilyTab>
              <FamilyTab
                active={family === "woodland-adventure"}
                testId="family-woodland-adventure"
                onClick={() => setFamily("woodland-adventure")}
              >
                Woodland adventures
              </FamilyTab>
            </div>

            {family === "folktale" ? (
              <TaleTypePicker
                onSelect={(id) => {
                  setSource({ kind: "atu", id });
                  setStep("form");
                }}
              />
            ) : family === "fable" ? (
              <FablePicker
                onSelect={(id) => {
                  setSource({ kind: "fable", id });
                  setStep("form");
                }}
              />
            ) : (
              <WoodlandAdventurePicker
                onSelect={(id) => {
                  setSource({ kind: "woodland-adventure", id });
                  setStep("form");
                }}
              />
            )}
          </>
        )}

        {step === "form" && source && (
          <StoryForm
            source={source}
            ageBand={ageBand}
            onAgeBandChange={setAgeBand}
            onGenerate={generate}
            onBack={() => setStep("pick")}
          />
        )}

        {step === "story" && (
          <StoryView
            raw={raw}
            status={status}
            errorMessage={errorCode ? ERROR_MESSAGES[errorCode] : undefined}
            notice={
              inexact && inexact.mode !== storyModeFor(ageBand)
                ? "This tale has only been written as a calm bedtime telling so far, so that is what you have here."
                : inexact
                ? `This tale's storybook is written for ages ${inexact.ageBand} at ${inexact.length} length, so this telling is that size.`
                : undefined
            }
            saved={saved}
            onSave={handleSave}
            onRegenerate={() => request && generate(request)}
            onNew={handleNew}
            onStop={handleStop}
            /* Provenance is for the parent, after the tale — never part of it. */
            behindTheStory={
              request?.kind === "fable" ? getFable(request.fableId) : undefined
            }
            arcNotes={
              request && mode === "arc" ? getStoryArc(sourceIdOf(request))?.safetyNotes : undefined
            }
          />
        )}
      </main>

      <footer className="no-print mt-10 pb-4 text-center text-xs text-muted">
        <Link href="/credits" className="hover:text-lavender">
          Sources &amp; credits
        </Link>
        <span className="mx-2">·</span>
        {mode === "arc" ? "Every tale gets its ending." : "Sweet dreams. Every tale ends in sleep. 💫"}
      </footer>
    </div>
  );
}

function FamilyTab({
  active,
  onClick,
  testId,
  children,
}: {
  active: boolean;
  onClick: () => void;
  testId: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-pressed={active}
      onClick={onClick}
      className={`min-h-11 rounded-xl px-2 py-2 text-xs font-medium transition sm:px-4 sm:text-sm ${
        active
          ? "bg-surface-2 text-starlight"
          : "text-muted hover:text-starlight"
      }`}
    >
      {children}
    </button>
  );
}
