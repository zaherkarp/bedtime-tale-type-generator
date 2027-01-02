# 🌙 Bedtime Tale Generator

Pick a real folktale **tale type** — a pattern from the Aarne–Thompson–Uther
(ATU) index — name a hero, and get a story. For ages 3–5 it is _engineered to end
in sleep_. For ages 6 and up the app crosses out "Bedtime" and tells a story with
a real dramatic arc instead; see [Two story models](#two-story-models).

In the bedtime model, whatever happens earlier — magic, mischief, a quest, a giggle —
every tale decelerates into a soft "goodnight" cadence, so the last line lands
like a held breath before sleep.

Built with **Next.js (App Router) + TypeScript + Tailwind**. Stories are
**assembled in the browser** from a corpus of author-written paragraphs — there
is no API, no key and no server. The whole app is a static export, which is why
it can live on GitHub Pages and keep telling stories on a phone with no signal.

See [`docs/procedural-assembly-design.md`](docs/procedural-assembly-design.md)
for how the assembly works and what it borrows from Emily Short's narration
plans and Bruno Dias's Improv.

![The tale-type picker](docs/screenshots/picker.png)

### Original Woodland adventures pilot

The separate **Woodland adventures** choice contains original, fictional story patterns, not a traditional tale type or an adaptation of a published novel. *The lantern at the ferry*, *The winter pantry*, *The bridge of woven reeds*, and *The village that growled* are medium-length pilots. The calm tellings described here now serve ages 3–5; ages 6 and up get the arc versions. Each uses the same deterministic local planner and assembler, with a dedicated source ID, age/length corpus key, safety notes and source fingerprint. Each story’s 30 directly authored original paragraphs require no model key or live inference. The fixed setting and cast keep every variant narratively consistent; only the hero's name is personalized in these pilots. The age and duration controls show what is genuinely available. Existing saved tales and the original two families are unchanged. Independent editorial review is required before publication.

![A generated story ending in sleep](docs/screenshots/story.png)

## Features

- **Real ATU tale types** — every story is shaped after a genuine tale type from
  the [Aarne–Thompson–Uther folktale index](https://en.wikipedia.org/wiki/Aarne%E2%80%93Thompson%E2%80%93Uther_Index),
  gently softened for bedtime.
  - **208 featured types** with a hand-authored narrative shape, signature motifs,
    and voice — Cinderella (ATU 510A), The Dragon-Slayer (300), The Gingerbread
    Man (2025) and the rest of the original twelve, plus the types promoted out
    of the generated tier as beats were written for them.
  - **A browsable catalogue** (`/browse`) of the full bedtime-safe set — search by
    name or ATU number, filter by category, and turn any type into a story. Darker
    or adult tale types are excluded entirely.
- **Fables & wisdom tales** — a second story family: 11 curated traditional
  fables from seven named traditions (Aesopic, Jātaka, Panchatantra,
  Hitopadesha, Kalīla wa Dimna, Akan, and Chinese, Japanese and Korean
  tradition), each grown from a 200-word kernel into a 600–1,600-word bedtime
  story, with parent-facing provenance and per-fable child-adaptation metadata.
- **The wind-down, for ages 3–5** — every tale type's beats end in a wind-down, and the
  final paragraph pool is written to land on sleep, so every story softens
  toward "goodnight" by construction rather than by instruction.
- **Age-aware** — 3–5 gets the wind-down; 6–8 and 9–12 each get their own arc.
- **A paced reveal** — the story arrives a paragraph at a time, at reading
  pace. It is assembled instantly; the pacing is presentational, and it is what
  the stop control and the reading view were built around.
- **Read aloud** — a slow, soothing text-to-speech voice (Web Speech API).
- **Local Library** — save favourites to your browser (nothing leaves the
  device, because there is nowhere for it to go); re-read, print, or delete
  them later.
- **Never the same twice** — the device remembers which paragraphs it has shown
  and prefers ones it has not, so a nightly reader works through the corpus
  instead of hearing the same telling on night three.
- **Print-friendly** — a clean stylesheet for a bedside printout.
- **Offline mock mode** — run and test the whole app with no API key.

## Quick start

```bash
npm install
npm run dev     # http://localhost:3000
```

That is the whole setup. No key, no environment file, no mock mode: the stories
live in `data/fragments/` and are assembled in the browser.

To see exactly what gets deployed:

```bash
npm run build        # emits out/
npm run serve:export # http://127.0.0.1:3100
```

### Reading the seams

The only real test of the prose is reading it, so there is a script for that:

```bash
npm run tellings:preview -- --id cinderella --count 3
npm run tellings:preview -- --id the-gingerbread-man --setting snow --count 6
```

## Scripts

| Script              | What it does                                  |
| ------------------- | --------------------------------------------- |
| `npm run dev`       | Start the dev server                          |
| `npm run build`     | Production build                              |
| `npm run start`     | Serve the production build                     |
| `npm run lint`      | ESLint                                        |
| `npm run typecheck` | `tsc --noEmit`                                |
| `npm test`          | Unit tests (Vitest)                           |
| `npm run test:e2e`  | End-to-end tests (Playwright, against `out/`) |
| `npm run serve:export` | Serve `out/` the way a static host would   |
| `npm run tellings:preview` | Assemble a few tellings and print them |
| `npm run fragments:audit` | The oatmeal gate over every corpus      |
| `npm run corpus-registry:build` | Regenerate `lib/corpus-registry.ts` |

## How it works

```
app/
  page.tsx            pick → form → story (client state machine)
  browse/page.tsx     searchable ATU catalogue → hands off to the generator
  library/page.tsx    saved tales (localStorage)
components/           TaleTypePicker, StoryForm, StoryView, Starfield, LibraryCard
data/fragments/       the corpora: author-written paragraphs, tagged
lib/
  atu-index.ts        the bedtime-safe ATU catalogue (all browsable tale types)
  tale-types.ts       the featured registry (the 12 originals + both promoted tiers)
  fables.ts           the curated fable corpus (the second story family)
  schema.ts           zod validation for the request (tagged by story family)
  narration-plan.ts   layer 1 — which beats are told, in what order
  fragments.ts        layer 2 — the tagged store and its scoring
  assemble.ts         layer 3 — seeded selection (Improv, made deterministic)
  tell.ts             the generator: source → corpus → plan → assemble
  corpus-registry.ts  GENERATED — one dynamic import per corpus
  corpus-store.ts     lookup, age/length fallback, cache
  tale-stream.ts      paces the reveal into the page's callbacks
  seen-fragments.ts   which paragraphs this device has read recently
  library.ts          localStorage read/write
  speech.ts           read-aloud helpers
```

Telling a story is: look the tale up in both registries, fetch its corpus chunk,
build a narration plan from the tale's beats, then resolve each slot by scoring
the tagged paragraph pools against the telling's own facts. It is deterministic
in a single seed, so a telling replays exactly. A parent's free-text details are
never interpolated into prose that could contradict them — a companion is
substituted, a setting is classified into a baked vocabulary and quoted in one
additive paragraph.

Each corpus is a separate code-split chunk (~24KB), so the browser downloads
only the story it is telling. `lib/corpus-registry.ts` is generated from
`data/fragments/` by `npm run corpus-registry:build` and checked in CI.

> **Coverage, stated plainly: 208 tale types in the catalogue, 3 with a corpus**
> (Cinderella, The Lion and the Mouse, The Gingerbread Man — all 6-8/medium).
> Every other pick reaches a "not written yet" message. The picker shows the
> full catalogue rather than hiding the gap.

### Two story models

A ten year old reader said the stories had no dramatic arc. That is what a
wind-down is, so the older groups now get a different model rather than a
livelier version of the same one. `lib/story-mode.ts` decides which applies.

|  | **Wind-down** (3–5) | **Arc** (6–8, 9–12) |
|---|---|---|
| Plan | the tale's beats plus atmospheric pauses | eight fixed steps: hook, trouble, attempt, setback, low, turn, climax, resolution |
| The typed name | the hero, or sometimes the listener | always the protagonist, with a role and a flaw |
| Ending | goodnight | resolved, and not asleep |
| Header | Bedtime Tales | ~~Bedtime~~ Tales |
| Defined in | the three registries | `lib/story-arcs.ts` |
| Prose | `data/fragments/<id>.6-8.medium.json` | `data/fragments/<id>.<age>.medium.arc.json` |

The calm prose keeps its original `6-8` filename because that is the reading
level it was written at. Arcs are one length and have a fixed cast and setting,
so the form hides the optional details for them. All seven tellable tales have an
arc at both ages, with two wordings per step.

To add one: append a `StoryArc`, write both corpora, then run
`npm run corpus-registry:build` and `npm run fragments:fingerprint -- --write`.
Read it with `npm run tellings:preview -- --id cinderella --age 9-12 --mode arc`.
`fragments:bake` writes only wind-down corpora.

### Two story families

The first screen has two doors, and they are genuinely different data models —
not one catalogue with a flag on it.

|  | **Folktales** | **Fables & wisdom tales** |
|---|---|---|
| Identified by | an ATU tale-type number | a named traditional story, in a named tradition |
| Lives in | `lib/atu-index.ts`, `lib/tale-types.ts` | `lib/fables.ts` |
| Size | 208 types, all hand-authored | 11 fables, all hand-modelled |
| Drives the prompt with | beats, signature elements, tone, opener | `coreBeats` + adaptation metadata + `expansionBeats` |
| Extras | Thompson motifs (up to 3 per story) | provenance, themes, per-fable child adaptation |
| Safety comes from | the stem screens in `lib/safety.ts`, plus review | per-fable metadata written by a person who read the tale |
| Length | 300 / 600 / 900 words | 600–800 / 900–1,200 / 1,300–1,600 words |
| Request | `{ kind: "atu", taleTypeId }` | `{ kind: "fable", fableId }` |

Both share everything that makes this a bedtime app: the same `SYSTEM_PROMPT`,
the same wind-down arc, the same age bands, the same sanitizing and injection
guard, the same streaming route, library, read-aloud and print.

**Why fables are not ATU tale types.** The ATU index is an index of *patterns*:
a number and a canonical title, with no answer to "whose telling, in which
collection, under what licence" — because for a pattern there is no single
answer. A fable is the opposite: "The Lion and the Mouse" is Perry 150 of the
Aesopic corpus, "The Quails and the Net" is Jātaka 33, and the tradition and the
collection are the interesting facts. Forcing fables into ATU would assign
numbers the index does not assign and flatten Panchatantra, Jātaka and Aesopic
transmission into one European scheme. So they get their own small registry.

**Requests stay backward compatible.** `taleRequestSchema` is a discriminated
union on `kind`, but any request arriving without a `kind` is stamped `"atu"`
first. Every request the app has ever sent, and every shared `/?type=<id>` deep
link, still validates unchanged. Fables opt in explicitly, and get `/?fable=<id>`.

### Fables: kernel, adaptation, expansion

Three ideas do all the work, and they are what a new curated fable has to supply.

**`coreBeats` — the kernel.** The causal spine that makes the traditional fable
recognisable: sequence, problem, reversal, inference, consequence. Drop one and
it stops being that fable. The brief tells the storyteller to play them through
*once*, cleanly, in the middle of the story. What is inherited is the mechanism,
never the prose.

**`expansionBeats` — where it may grow.** A traditional fable is 150–300 words
and a bedtime story is 900–1,500, and the naive way to close that gap — running
the encounter three times, or padding the conflict — destroys the fable, because
a reversal that happens repeatedly is not a reversal. So the brief allocates the
extra length outward, to setting, travel, ordinary routines, relationships,
discovery, aftermath, reflection and the sleepy return, and says explicitly where
length may *not* come from. `expansionBeats` name the places this particular tale
grows well. Mouse meets lion, mouse helps lion — with a world built around it,
not four more meetings.

The default shape is ordinary world → a reason to travel → approach → the kernel
→ the result settling → understanding it → the journey home → narrowing senses →
somewhere safe → sleep. It is offered as a shape, not a checklist; ten literal
beats produces ten mechanical paragraphs. The last third still obeys the global
wind-down arc, and the moral is asked to arrive through events and reflection
rather than a closing `MORAL:` line.

**`adaptation` — the child-safety metadata.** Traditional fables contain a great
deal that has no business at bedtime, and "make it child-friendly" hands that
judgement to the model afresh on every request. Instead the corpus carries it, in
a file that can be reviewed in a pull request. Each fable names its `concerns`
from a fixed list — death, injury, predation, threat, abandonment, betrayal,
humiliation, punishment, coercion, frightening transformation, hunger peril —
and then says what to do, with four verbs that are not synonyms:

- **`preserve`** — the reason the fable works;
- **`soften`** — keep it, lower its temperature;
- **`substitute`** — swap it for something carrying the same weight;
- **`remove`** — leave it out; nothing replaces it.

`preserve` exists to stop the other three from sterilising the tale. If
cleverness beats brute force because a weak character escapes being eaten, the
adaptation may remove the eating — but not the asymmetry, the real problem, the
inference, or the escape. **"Safe" must not come to mean "nothing happens"**, and
the brief says so in as many words. `ageFloor` marks tales kept for older
listeners; picking a younger band does not refuse the request, it asks for every
softening applied in full, because a parent who knows their child outranks a
number in a data file.

### Adding a curated fable

Append one object to `FABLES` in `lib/fables.ts`. Nothing else changes — the
picker, the schema, the brief and the provenance panel are all driven from it.

1. `id` (kebab-case, must not collide with an ATU id), `title` (our own English
   title, not any translator's wording), `emoji`, `tradition` (add it to
   `FABLE_TRADITIONS` if it is new — name a people, a language community or a
   textual tradition, never a continent), `region`, and a one-sentence `setup`
   for the card.
2. `coreBeats` — 4–7 beats, in your own words, describing structure. Never paste
   a telling.
3. `themes`, and `expansionBeats` naming where this tale has room to breathe.
4. `adaptation` — `concerns`, then `preserve` (always), and whichever of
   `soften` / `substitute` / `remove` the concerns require. A fable with concerns
   and no handling fails `tests/unit/fables.test.ts`.
5. `source` — see below.

**Provenance expectations.** Record the collection, the compiler or collector as
an attribution rather than an assertion of authorship, the year of the *cited
edition*, and any scholarly designation (`Perry 150`, `Jātaka 33`). Then set
`confidence`, and if it is not `high`, write a `note` saying exactly what is
uncertain — the note is shown to parents. Prefer primary and public-domain
editions, university, library and museum references, Gutenberg or Internet
Archive scans of appropriate historical editions, and standard folklore
reference works; do not treat generic "world folktale" sites as authoritative.
A URL is optional and should be omitted rather than guessed. **Never invent
cultural provenance**, and never round a disputed attribution up to a certain
one.

**What must never be stored here.** No copyrighted modern retelling, in whole or
in part. No public-domain translation's prose either — this repo stores
structured factual metadata and our own summaries of traditional structure, and
the app generates original prose over them. The "Behind the story" panel says
plainly that the tale is inspired by a tradition and is *not* an authentic
traditional telling; nothing in the product should imply otherwise.

### The three catalogue tiers

The catalogue is 208 tale types. The tier field records how each one got here,
ordered by how much anybody has vouched for it — and as of the promotion pass,
every type sits in the top tier:

| Tier | Count | Where | Drives the prompt with |
|---|---|---|---|
| `featured` | 208 | `lib/tale-types.ts` + `lib/tale-types-curated.ts` + `lib/tale-types-extended-authored.ts`, hand-authored | beats, signature elements, tone, opener |
| `curated` | 0 | `EXTRA_TYPES` in `lib/atu-index.ts`, hand-authored | title + blurb |
| `extended` | 0 | `lib/atu-extended.ts`, generated **then read** | title + blurb |

`curated` and `extended` are both empty: every type in them has been promoted.
Nothing in the catalogue now drives the prompt from a bare title. The tiers stay
in the model because they are where the next un-promoted type lands — a new
hand-written blurb-only entry, or a knowledge-base regeneration adding codes
nobody has written beats for yet.

`extended` is shrinking the same way. `lib/tale-types-extended-authored.ts`
takes generated-tier entries and gives them beats, and `lib/atu-index.ts`
filters any promoted id out of the generated tier so the catalogue never lists
one twice. The generated file itself still lists every type the pipeline
screened, which is correct: it records what the knowledge base produced, and
promotion is a fact about this repo rather than about that pipeline.

Each promoted entry records what its beats were written from, in a `source`
field: either a named public-domain edition with its Gutenberg id, or
`knowledge` where no text was consulted. 30 of the 146 carry an edition; the
other 116 do not, and say so.

That ratio is close to the ceiling rather than a backlog. Searching eleven
public-domain collections and confirming each candidate by reading it found a
usable English text for about a fifth of the generated tier. The remainder is
ATU long-tail material never translated into English, and the concordance that
would map a type number to a text is Uther 2004, which `kb/` deliberately does
not ingest. Title matching alone was tried and was roughly 40% wrong.

A promoted entry keeps its ATU number — that is its identity — but gets a
child-facing `label` in place of the canonical scholarly title, a re-chosen
emoji (the generated tier assigns those from a per-division rotation, so a wolf
story can arrive carrying a turtle), and a `tagline` written for the
storyteller. Its original blurb stays on the browse card, and the canonical
title stays in `lib/atu-canonical.ts` with its source and licence.

Only `buildUserBrief()` in `lib/prompt.ts` (server-only) reads a `featured`
type's beats, signature elements, tone, or opener. Everything else — the
picker, the browse grid, `lib/atu-index.ts` — needs just the label, emoji,
tagline, ATU number, and category, so those six fields live separately in the
generated `lib/tale-types-catalogue.ts` (`npm run tale-catalogue:build`).
Client components import that instead of the full registry, so the ~55KB of
prompt-only prose never rides along into the browser bundle.

**Adding a hand-authored type:** append one object to `EXTRA_TYPES` — `id`,
`atu`, `title`, `emoji`, and a gentle `blurb`; the category is derived from the
ATU number. To make it featured, also add a `TaleType` record with the same `id`
carrying `beats`, `signatureElements`, `tone` and `exampleOpener`. Keep it
bedtime-safe: no death, peril, horror, cruelty, or romance.

The home picker deliberately shows only the original twelve. Sixty-two cards is
a wall to scroll past on a phone at bedtime, and the rest are one tap away.

**On the beats for the fifty:** they are written as the *gentle* telling, not
the faithful one. Rapunzel's prince traditionally falls into thorns and is
blinded; the Fisherman's Wife ends in a storm and a hovel; the Fox and the Crow
ends with the crow humiliated. `SYSTEM_PROMPT` forbids all of that, so writing
the beats faithfully would only set the brief arguing with the safety rules —
and the brief would lose, less predictably. They were written from knowledge of
these very well-known tales rather than from the public-domain texts, which
means nothing is quoted but also that they are checked against the shape of a
tale rather than against an edition.

**Regenerating the extended tier** (needs the knowledge base export):

```bash
npm run catalogue:propose   # ATU index → data/atu-candidates.json
npm run catalogue:build     # candidates + motif screens → lib/atu-extended.ts
npm run motifs:build        # → lib/motifs.ts and lib/credits.ts
```

### How the generated tier stays bedtime-safe

The full ATU index is ~2,250 tale types and most of them have no business in a
bedtime app. Four automated screens run in order, each failing closed:

1. **The stem screen** (`lib/safety.ts`) over the canonical title. It matches
   *stems*, not words, because an earlier word-matching version passed ATU 36 —
   "The Fox **Rapes** the She-Bear" — on the grounds that its list held `rape`
   and `raped` but not `rapes`.
2. **Two whole divisions are excluded outright.** *Anecdotes and Jokes*
   (1200–1999) are funny because somebody is humiliated, and *Tales of the
   Stupid Ogre* (1000–1199) turn on harming an ogre. Both are structurally at
   odds with "humour is warm and never mean". A word list will always be one
   unfamiliar word behind; a structural rule will not.
3. **Motif screens.** A tale type with no motif data is dropped — "we could not
   check" is not a pass. So is any type carrying a motif with a knowledge-base
   content advisory, or whose *motif labels* trip the stem screen. Labels are
   far more descriptive than titles, so this catches the most.
4. **A regression list** in `tests/unit/atu-index.test.ts` names every cut ATU
   number and fails if a regeneration lets one back in.

And then — decisively — **somebody read them.** The screens produced 254 types;
reading all 254 found that about a quarter should not have been there: flaying,
mutilation, crucifixion, twenty-odd marriage plots, and a dozen index buckets
like "Unfinished Tales" that are not stories at all. None of those was a bug in
the screens; they are the vocabulary and judgement gaps a word list will always
have.

So `data/atu-blurbs.reviewed.json` carries a verdict for every tale type, with
the reason for each of the 109 cuts, and `tests/unit/atu-extended.test.ts` fails
if anything ships without a `"safe"` record. The tier is reviewed data, not
screen output. Changing a screen changes which candidates reach the review file,
so the test is also what catches a newly-admitted type nobody has looked at.

None of that is the real backstop. `SYSTEM_PROMPT` in `lib/prompt.ts` forbids
death, injury, peril, cruelty, horror and romance in **every** story regardless
of tale type, and the wind-down arc applies unconditionally. The screens decide
what a parent is *offered*; the prompt decides what a child *hears*.

Generated entries carry no blurb. A model could write one for each, but an
invented description printed next to a real ATU number reads as authoritative
when nobody has read the tale — so the catalogue shows the number and division
and says nothing it cannot stand behind.

### Traditional twists (motifs)

`lib/motifs.ts` carries 340 Thompson Motif-Index motifs across 137 tale types —
the real ones folklorists recorded, filtered to those short and gentle enough to
hand a bedtime storyteller. The form offers up to three per story. The knowledge
base records these links as *inferred* rather than asserted, so the prompt asks
for them as ingredients and never as a plot. Attribution is required by their
licences and is shown at `/credits`.

### Tale-type data & sources

Tale-type numbers and titles follow the ATU index, cross-checked against
CC0 [Wikidata property P2540](https://www.wikidata.org/wiki/Property:P2540) and
the open [`trilogy`](https://github.com/j-hagedorn/trilogy) dataset. Full
public-domain tale texts (for reference) live at
[Ashliman's Folktexts](https://sites.pitt.edu/~dash/folktexts.html) and the
[Multilingual Folk Tale Database](http://www.mftd.org/). The one-line blurbs in
this repo are original, bedtime-framed descriptions — not the academic ATU
summaries.

## On your phone

The app is an installable PWA. Open it on a phone, use "Add to Home Screen", and
it launches standalone with its own icon and no browser chrome.

- **Offline, including new stories.** A service worker (`public/sw.js`) caches
  the app shell and the corpus chunks, and saved tales live in `localStorage`,
  so a phone with no signal can both reopen a saved tale and tell a fresh one.
  The e2e suite proves it. Shell routes are cached with trailing slashes on
  purpose: a static host answers the slashless form with a redirect, and WebKit
  refuses a cached redirect served for a navigation.
- **Reading controls.** A−/A+ text sizing and a "deep night" mode that dims the
  whole palette a further notch, both remembered per device and applied on every
  page.
- **Screen wake lock** while a story streams or is read aloud, so the phone does
  not lock two paragraphs from "goodnight".
- **Safe-area insets** so nothing hides under a notch or a home indicator.

Pinch-to-zoom is deliberately left enabled. Locking it is a common way to make a
web app feel native and it takes zoom away from anyone who needs it, which for a
page of prose read in the dark is exactly the wrong trade.

## Privacy

No story details leave your device. There is no server and no API: the story is
assembled in your browser from files the site already downloaded, and a child's
name, companion or setting never travels anywhere. Saved tales live only in
`localStorage`.

The one thing that does leave is a page view. [GoatCounter](https://www.goatcounter.com/)
counts each full page load: the path (prefixed with the host, such as
`tales.zaherkarp.com/browse/`), the page title, the referrer and the screen
width. It sets no cookies. The only query parameters this app ever puts in a
URL are tale-type ids (`?type=`, `?fable=`), so the path never carries a name.
Navigating between pages inside the app is not counted, only the first load.

## Deployment

A static export (`output: "export"`), deployed to GitHub Pages at
**[tales.zaherkarp.com](https://tales.zaherkarp.com)** by
`.github/workflows/deploy.yml` on every push to `main`.

```bash
npm run build        # emits out/ — plain HTML, CSS and JS
npm run serve:export # serve it the way a static host would
```

It will run on any static host. Three things the export requires, each of which
failed loudly once before being fixed:

- **`trailingSlash: true`.** A static host serves `/browse/` from
  `/browse/index.html` and has no rewrite layer, so without this every route but
  the index 404s *after deploying* while working under `next dev`.
- **`export const dynamic = "force-static"` in `app/manifest.ts`**, which
  compiles to a route handler and is otherwise rejected by the build.
- **A `CNAME`.** `public/CNAME` carries the custom domain into `out/`, and the
  deploy workflow checks it survived — losing it drops the site to the
  `github.io` URL, where every absolute path breaks.

No keys, no secrets, no rate limiting to worry about: there is no cost per story
and nothing to protect. The passcode gate this app used to need is gone with the
API that made it necessary.

## The ATU knowledge base

`kb/` holds a separate deliverable: a provenance-first folklore knowledge base
of ATU tale types and Thompson Motif-Index motifs, built to the architecture in
[`docs/atu-kb-assessment.md`](docs/atu-kb-assessment.md). It is a Python +
Postgres subproject with no runtime connection to this app — see
[`kb/README.md`](kb/README.md) to run it, and
[`docs/atu-kb-decisions.md`](docs/atu-kb-decisions.md) for the decisions taken
and the rights questions that remain open.

The app consumes it only at build time. `npm run sync:atu` regenerates the
factual fields of `lib/atu-index.ts` — ATU number and canonical title — from the
knowledge base's license-filtered export, and never touches the hand-authored
`blurb`, `emoji` or `id`. Those are original bedtime content, deliberately not
the academic summaries, and the knowledge base does not model them. Without an
export present the script is a no-op, so `npm run build` never depends on
Postgres.

### Ready-to-read collection

The static `/collection/` route contains 110 synthetic no-key test tellings (10 initial and 100 batch-generated), organized into six story-type groups. The story text is unchanged from those generated outputs; titles or heroes may repeat across distinct versions. They are a public collection, not user-supplied personal data or automatically saved stories. Reading does not change the local library. An explicit Save to My Library uses the same capacity-safe and duplicate-aware importer. The collection includes original Woodland Adventures (not Redwall characters or text), Cinderella variants, Gingerbread Man variants, and Lion and the Mouse variants.
