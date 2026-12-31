"use client";

import { useState } from "react";
import { type AgeBand, type TaleLength } from "@/lib/tale-types";
import { getAtuEntry } from "@/lib/atu-index";
import { getFable } from "@/lib/fables";
import { getWoodlandAdventure } from "@/lib/woodland-adventures";
import { AGE_BANDS, AGE_BAND_ORDER } from "@/lib/age-bands";
import { lengthsFor, LENGTH_ORDER } from "@/lib/length";
import { motifsFor } from "@/lib/motifs";
import { MAX_MOTIFS, type StorySource, type TaleRequest } from "@/lib/schema";
import { isReady } from "@/components/ReadyBadge";
import { hasMode } from "@/lib/corpus-store";
import { getStoryArc } from "@/lib/story-arcs";
import { storyModeFor } from "@/lib/story-mode";

export default function StoryForm({
  source,
  ageBand,
  onAgeBandChange,
  onGenerate,
  onBack,
}: {
  source: StorySource;
  ageBand: AgeBand;
  onAgeBandChange: (band: AgeBand) => void;
  onGenerate: (req: TaleRequest) => void;
  onBack: () => void;
}) {
  // One header, three catalogues. The rest of the form is shared across
  // families, which is exactly why they share it: hero, age, length and the
  // optional details mean the same thing whichever door you came through.
  const fable = source.kind === "fable" ? getFable(source.id) : undefined;
  const tale = source.kind === "atu" ? getAtuEntry(source.id) : undefined;
  const adventure = source.kind === "woodland-adventure" ? getWoodlandAdventure(source.id) : undefined;
  const title = fable?.title ?? tale?.title ?? adventure?.title;
  const emoji = fable?.emoji ?? tale?.emoji ?? adventure?.emoji;
  const subtitle = fable
    ? `${fable.tradition}${fable.region ? ` · ${fable.region.split(";")[0]}` : ""}`
    : tale
      ? `ATU ${tale.atu} · ${tale.category}`
      : adventure ? "Original woodland adventure" : undefined;
  // An arc has a fixed cast, place and plot, so the free-text details and the
  // motifs have nothing to change. They are hidden rather than quietly ignored.
  const arc =
    storyModeFor(ageBand) === "arc" && hasMode(source.id, "arc")
      ? getStoryArc(source.id)
      : undefined;
  const LENGTHS = lengthsFor(arc ? "arc" : source.kind === "atu" ? "folktale" : source.kind);

  const [heroName, setHeroName] = useState("");
  const [chosenLength, setLength] = useState<TaleLength>("medium");
  // Arcs and woodland tales are written at one length only. The earlier choice
  // is kept, so switching back to a calm folktale restores it.
  const mediumOnly = !!arc || !!adventure;
  const length: TaleLength = mediumOnly ? "medium" : chosenLength;
  const [companions, setCompanions] = useState("");
  const [setting, setSetting] = useState("");
  const [lesson, setLesson] = useState("");
  const [touched, setTouched] = useState(false);
  const [motifCodes, setMotifCodes] = useState<string[]>([]);

  // The real Thompson motifs recorded for this tale type, already screened.
  // Fables have none: the Thompson index records motifs against ATU tale
  // types, and inventing links for this corpus would be worse than having none.
  const motifs = tale ? motifsFor(tale.atu) : [];

  const heroMissing = heroName.trim().length === 0;

  /**
   * Whether this tale has prose to assemble from.
   *
   * Asked here, one screen before Generate, because this is the last moment the
   * answer is cheap. The pickers already badge it, but a parent can arrive at
   * this form from a `/?type=` link, from the library, or from a browse card
   * they tapped past the badge — so the form says it again rather than assuming
   * the badge was read. See `components/ReadyBadge.tsx` for why unbaked tales
   * are marked rather than removed.
   */
  const ready = isReady(source.id);

  function toggleMotif(code: string) {
    setMotifCodes((cur) =>
      cur.includes(code)
        ? cur.filter((c) => c !== code)
        : cur.length >= MAX_MOTIFS
          ? cur
          : [...cur, code],
    );
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (heroMissing) return;
    const common = {
      heroName: heroName.trim(),
      ageBand,
      length,
      // Typed for a calm telling and then switched to an arc: drop them here too.
      companions: (!arc && companions.trim()) || undefined,
      setting: (!arc && setting.trim()) || undefined,
      lesson: (!arc && lesson.trim()) || undefined,
    };
    onGenerate(
      source.kind === "fable"
        ? { kind: "fable", fableId: source.id, ...common }
        : source.kind === "woodland-adventure"
          ? { kind: "woodland-adventure", adventureId: source.id, ...common }
          : {
            kind: "atu",
            taleTypeId: source.id,
            ...common,
            motifCodes: !arc && motifCodes.length ? motifCodes : undefined,
          },
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-xl">
      <div className="mb-6 flex items-center gap-3">
        <span className="text-4xl" aria-hidden="true">
          {emoji}
        </span>
        <div>
          <p className="font-serif text-2xl text-starlight">{title}</p>
          {subtitle && (
            <p className="text-xs font-medium uppercase tracking-wide text-lavender">
              {subtitle}
            </p>
          )}
          <button
            type="button"
            data-testid="back-button"
            onClick={onBack}
            className="text-sm text-lavender underline-offset-2 hover:underline"
          >
            ← Choose a different tale
          </button>
        </div>
      </div>

      {/* Hero name */}
      <div className="mb-6">
        <label htmlFor="heroName" className="mb-1 block font-medium text-starlight">
          Who is the story about?
        </label>
        <input
          id="heroName"
          data-testid="hero-name"
          type="text"
          maxLength={40}
          value={heroName}
          onChange={(e) => setHeroName(e.target.value)}
          placeholder="A name, e.g. Amara"
          className="w-full rounded-xl border border-white/15 bg-surface/70 px-4 py-3 text-starlight placeholder:text-muted focus:border-amber/60 focus:outline-none"
          aria-invalid={touched && heroMissing}
          aria-describedby={touched && heroMissing ? "heroName-error" : undefined}
        />
        {touched && heroMissing && (
          <p id="heroName-error" className="mt-1 text-sm text-amber">
            Please tell us who the story is about.
          </p>
        )}
      </div>

      {arc ? (
        <p data-testid="arc-note" className="mb-6 rounded-xl border border-white/10 bg-surface/60 p-4 text-sm text-muted">
          Your hero is {arc.protagonist}. This one is a full story with trouble, a
          climax and a real ending, so it is not written to send anyone to sleep.
        </p>
      ) : adventure && (
        <p data-testid="woodland-pilot-note" className="mb-6 rounded-xl border border-white/10 bg-surface/60 p-4 text-sm text-muted">
          Your hero is {adventure.protagonist}. This is the calm telling, and it ends in goodnight.
        </p>
      )}
      {/* Age band */}
      <fieldset className="mb-6">
        <legend className="mb-2 font-medium text-starlight">
          Who is listening?
        </legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {AGE_BAND_ORDER.map((id) => {
            const band = AGE_BANDS[id];
            const active = ageBand === id;
            return (
              <button
                key={id}
                type="button"
                data-testid={`age-band-${id}`}
                aria-pressed={active}
                onClick={() => onAgeBandChange(id)}
                className={`rounded-xl border px-3 py-3 text-left transition ${
                  active
                    ? "border-amber/70 bg-surface-2"
                    : "border-white/12 bg-surface/60 hover:border-white/25"
                }`}
              >
                <span className="block font-medium text-starlight">
                  {band.label}
                </span>
                <span className="block text-xs text-muted">{band.hint}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      {/* Length */}
      <fieldset className="mb-6">
        <legend className="mb-2 font-medium text-starlight">How long?</legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {LENGTH_ORDER.map((id) => {
            const len = LENGTHS[id];
            const active = length === id;
            return (
              <button
                key={id}
                type="button"
                data-testid={`length-${id}`}
                aria-pressed={active}
                disabled={mediumOnly && id !== "medium"}
                onClick={() => setLength(id)}
                className={`flex min-h-14 flex-row items-center justify-between gap-2 rounded-xl border px-4 py-3 text-left transition disabled:cursor-not-allowed disabled:opacity-40 sm:flex-col sm:justify-center sm:text-center ${
                  active
                    ? "border-amber/70 bg-surface-2"
                    : "border-white/12 bg-surface/60 hover:border-white/25"
                }`}
              >
                <span className="font-medium text-starlight">{len.label}</span>
                <span className="text-xs text-muted">{len.readAloud}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      {/* Folklore motifs — only where the knowledge base has some for this type */}
      {!arc && motifs.length > 0 && (
        <fieldset className="mb-6">
          <legend className="mb-1 font-medium text-starlight">
            Add a traditional twist?
          </legend>
          <p className="mb-3 text-sm text-muted">
            Real threads folklorists recorded for this tale type. Pick up to{" "}
            {MAX_MOTIFS} — or none at all.
          </p>
          <div className="flex flex-wrap gap-2">
            {motifs.map((m) => {
              const active = motifCodes.includes(m.code);
              const full = !active && motifCodes.length >= MAX_MOTIFS;
              return (
                <button
                  key={m.code}
                  type="button"
                  data-testid={`motif-${m.code}`}
                  aria-pressed={active}
                  disabled={full}
                  onClick={() => toggleMotif(m.code)}
                  title={`Thompson Motif-Index ${m.code}`}
                  className={`min-h-10 rounded-full border px-4 py-2 text-left text-sm transition ${
                    active
                      ? "border-amber/70 bg-surface-2 text-starlight"
                      : "border-white/15 text-muted hover:border-white/25"
                  } ${full ? "cursor-default opacity-40" : ""}`}
                >
                  {active ? "✨ " : ""}
                  {m.label}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      {/* Optional details */}
      {!adventure && !arc && <details className="mb-6 rounded-xl border border-white/10 bg-surface/40 px-4 py-3">
        <summary className="cursor-pointer font-medium text-starlight">
          Add a few details (optional)
        </summary>
        <div className="mt-4 space-y-4">
          <OptionalField
            id="companions"
            label="Companions or friends"
            placeholder="e.g. a sleepy dragon named Pip"
            value={companions}
            onChange={setCompanions}
          />
          <OptionalField
            id="setting"
            label="Setting or place"
            placeholder="e.g. a lighthouse by the sea"
            value={setting}
            onChange={setSetting}
          />
          <OptionalField
            id="lesson"
            label="A gentle lesson"
            placeholder="e.g. it's okay to ask for help"
            value={lesson}
            onChange={setLesson}
          />
        </div>
      </details>}

      {!ready && (
        <p
          data-testid="unbaked-warning"
          role="status"
          className="mb-3 rounded-xl border border-white/10 bg-surface/60 p-4 text-sm text-muted"
        >
          This tale type is in the folklore index, but its bedtime prose has not
          been written into the app yet, so it cannot be told tonight. Go back
          and look for{" "}
          <span className="font-medium text-amber">✶ Ready tonight</span>.
        </p>
      )}

      <button
        type="submit"
        data-testid="generate-button"
        className="min-h-14 w-full rounded-xl bg-amber px-6 py-4 text-lg font-semibold text-night shadow-lg transition hover:bg-amber-soft focus-visible:outline-2"
      >
        Tell me a story ✨
      </button>
    </form>
  );
}

function OptionalField({
  id,
  label,
  placeholder,
  value,
  onChange,
}: {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm text-muted">
        {label}
      </label>
      <input
        id={id}
        data-testid={`field-${id}`}
        type="text"
        maxLength={120}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-lg border border-white/12 bg-surface/60 px-3 py-2 text-starlight placeholder:text-muted focus:border-amber/60 focus:outline-none"
      />
    </div>
  );
}
