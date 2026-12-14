# Project Plan — Bedtime Tale Generator

## What this is

A web app that generates custom children's bedtime stories. A parent or child
picks a **tale type**, names a hero, and the app streams an original story from
the Claude API. The product's defining idea: **every tale is engineered to end
in sleep** — a global "wind-down arc" in the storyteller's prompt makes every
story, regardless of type, decelerate into a soft goodnight.

## Decisions

| Decision           | Choice                                   | Why                                                       |
| ------------------ | ---------------------------------------- | -------------------------------------------------------- |
| Product            | AI bedtime-story generator (web app)     | The best reading of the repo name; shippable end product |
| Stack              | Next.js 16 (App Router) + TS + Tailwind 4 | One deployable full-stack app                            |
| Model              | `claude-opus-4-8`, adaptive thinking, `effort: low` | High-quality prose; low effort keeps latency down |
| Streaming          | Route handler → web `ReadableStream` → NDJSON | Tokens reach the child as they're written           |
| Persistence        | `localStorage` only (no DB)              | Privacy — a child's name never sits on a server          |
| Offline/testing    | `MOCK_TALE=1` canned storyteller         | Hermetic dev, demos, and e2e without an API key          |
| Auth / rate limits | None in MVP                              | Personal-deploy scope; documented as a risk              |
| Second story family | Curated fables in their own registry, not ATU | Fables have provenance ATU cannot express |
| Fable request shape | `kind`-tagged discriminated union, untagged ⇒ `atu` | New family opts in; every old request still validates |
| Fable corpus scale  | 11 hand-modelled seeds, transparent TS data | Architecture is the deliverable; no DB, scraper or CMS |
| Catalogue depth     | Promote every generated type into the hand-authored registry | 208 browsable types but only 62 with beats made the catalogue look deeper than it read; all 208 now carry beats |
| Promotion mechanics | Third registry file; generated tier filtered by id in `lib/atu-index.ts` | Keeps the generated file an honest record of the pipeline, and the catalogue free of duplicates |
| Beat provenance     | Per-entry `source`: a named edition, or `knowledge` | Only ~21% of the tier has a locatable public-domain text, so one file-level caveat averaged two different things together |
| Static deployment   | Procedural assembly from baked fragments, not baked stories | GitHub Pages cannot run the streaming route; baked stories fix the prose per (type, age, length) |
| Assembly design     | Short's narration plan over Dias's Improv selection engine | They solve different halves; Improv has no layer that varies *what* is narrated |
| Assembly granularity| Whole paragraphs, selected never composed        | Short's rule. Seams and agreement bugs live below the paragraph |
| Oatmeal check       | Improv's `audit` promoted to a CI gate           | Their fragments were hand-written and read; ours are generated in bulk and read by nobody |
| Companions, assembled | Substituted by name, plus a `carries:companion` tag | A noun phrase is referentially opaque, so free text survives; the tag is what gives it something to do |
| Setting, assembled  | Classified to a baked vocabulary, spent on one additive paragraph | Substituting raw words into one paragraph contradicts the other eight; conditioning every slot multiplies the corpus fivefold |
| Lesson, assembled   | Dropped from the assembly path                   | The product's own stance is themes, not a stated moral; the live route keeps the field |
| Where the bake runs | Off CI, committed as data, verified by `--check`  | No job needs a secret; a Claude API key cannot be a network secret anyway |
| Corpus staleness    | A per-input registry fingerprint, checked in CI  | Slot ids are positional, so an edited beat left every other check green |

## Core design

- **Tale-type registry** (`lib/tale-types.ts`) is the heart of the app. Each of
  the 8 entries carries everything the UI and the prompt need (`beats`,
  `signatureElements`, `tone`, `exampleOpener`). Adding a type = one object.
- **Prompt** (`lib/prompt.ts`): a static system persona encodes the wind-down
  arc, per-age safety rules, and the output contract (title as a Markdown H1).
  The per-request brief assembles the registry entry + form fields, with user
  input sanitized and explicitly framed as story _data_, never instructions.
- **API route** (`app/api/tale/route.ts`): zod-validates the request, then
  streams either the live Claude story or the mock, emitting NDJSON events.
  Typed SDK errors and `stop_reason` (`refusal`, `max_tokens`) map to gentle,
  child-appropriate copy.
- **UI**: a `pick → form → streaming story` state machine under a CSS night sky,
  with read-aloud, save-to-library, print, and regenerate. The pick step has two
  doors — Folktale and Fable & wisdom tale — that share the form and everything
  after it.

### The second story family (fables & wisdom tales)

- **Registry** (`lib/fables.ts`): 11 curated traditional fables across seven
  named traditions. Each carries provenance (collection, collector, designation,
  and an honest `confidence` with a note when it is not `high`), `coreBeats` (the
  causal kernel), `themes`, `expansionBeats`, and `adaptation` metadata naming
  its `concerns` and what to preserve / soften / substitute / remove. Structured
  metadata and our own summaries only — never traditional or modern prose.
- **Brief** (`lib/fable-prompt.ts`): three blocks — kernel, adaptation,
  expansion — appended to the same shared tail (details, audience, length,
  injection guard) as an ATU brief. `buildUserBrief()` dispatches between two
  source builders rather than growing a conditional. Provenance is deliberately
  excluded from the brief and asserted absent by a test.
- **Length** (`lib/length.ts`): the same three ids reinterpreted for fables
  (600–800 / 900–1,200 / 1,300–1,600 words, with their own token ceilings), so
  the request shape and saved library entries stay compatible while a fable gets
  the room its expansion grammar needs.
- **Provenance UI** (`components/BehindTheStory.tsx`): a collapsed, parent-facing
  panel shown after the tale, keeping the traditional source, our adaptation and
  the generated story visibly distinct.

## Verification

- `npm run lint`, `npm run typecheck`, `npm test` (202 unit tests), `npm run build`
  all pass. Unit tests cover the registry integrity, schema accept/reject for
  both story families, prompt assembly + injection framing, the fable kernel /
  expansion / adaptation blocks, provenance staying out of the brief, length
  mapping, and story parsing. Two more cover promotion out of the generated
  tier: that a promoted id traces back to something the pipeline actually
  produced, and that it appears once, as featured, with its ATU number intact.
- `npm run test:e2e` (Playwright, mock mode, 19 tests) covers the happy path
  (pick → fill → streamed story → save → library), the fable door and its
  provenance panel, the empty-library state, and a gentle error state.
- CI (`.github/workflows/ci.yml`) runs lint → typecheck → unit tests → build on
  every push and PR. (E2e runs locally against mock mode.)

## Procedural assembly (shipped)

The way stories are made. Every tale is assembled in the browser from the
committed corpora; there is no API and no key. `docs/procedural-assembly-design.md`
carries the architecture, the prior art it combines, and the four things building
it proved wrong.

- **Layer 1** (`lib/narration-plan.ts`) decides which beats are told, in what
  order, and how many digressions sit between them. The spine always plays in
  full: `TaleType.beats` and `Fable.coreBeats` are what make a tale recognisable.
- **Layer 2** (`lib/fragments.ts`) is the tagged store. Tags are arrays from
  general to specific, so specificity ranks and contradiction excludes.
- **Layer 3** (`lib/assemble.ts`) is Improv's engine — groups, tags, salience,
  `bind`, `reincorporate`, `audit` — reimplemented seeded, so a telling replays
  from one number and a library entry stores a seed instead of prose.
- **The gate** (`npm run fragments:audit`) fails the build on dead fragments,
  dominant fragments, unresolved placeholders, or tellings that are quantitatively
  near-identical. It caught a real correlated-seed defect on its first run.
- **Reading it** (`npm run tellings:preview`) is the only test of whether the
  prose holds together, and that judgement stays with a person.

Three corpora are committed, one per story structure (`cinderella` ATU 510A,
`lion-and-the-mouse` fable, `the-gingerbread-man` formula tale), all 6-8/medium.
Each was written by a model in a working session rather than by
`scripts/bake-fragments.ts`, which has never run against the live API. Their
`provenance.via` records which, because the two are the same authorship and not
the same reproducibility.

**The gap, stated plainly: 208 tale types in the catalogue, 3 with a corpus.**
Every other pick reaches a "not written yet" message. Closing that is the next
piece of work, and it is bounded by corpus authoring rather than by anything in
the engine.

## Static deployment

The app is a static export (`output: "export"`), deployed to GitHub Pages at
`tales.zaherkarp.com` by `.github/workflows/deploy.yml` on every push to `main`.

- **No server, no secret.** The API routes and the passcode gate are gone: a
  static site has neither a budget to protect nor a place to keep a key.
- **`lib/tell.ts`** is the generator — source, corpus, plan, assemble.
  `lib/tale-stream.ts` paces the reveal so the reading experience survives the
  story being finished before the first word appears.
- **Corpora are code-split**, one chunk per tale, through the generated
  `lib/corpus-registry.ts`. The browser downloads only the story it is telling.
  `npm run corpus-registry:check` fails CI if the registry drifts from
  `data/fragments`.
- **Offline works**, which the API version could never do: the service worker
  caches the shell and the corpus chunks, and the e2e suite proves a saved tale
  reopens on a phone with no signal.
- **The e2e suite runs against `out/`**, served by `scripts/serve-export.ts` —
  the deployed artifact, not a Next server.

`docs/procedural-assembly-design.md` records the three things this cost that were
not obvious in advance: `app/manifest.ts` is a route handler, `trailingSlash`
is required and broke the service worker, and code-splitting forces a generated
registry.

## Backlog (not built)

Surfacing each tale's `source` in the UI, so a reader can see which stories rest
on a read edition and which do not · a browse/search page for the fable corpus once it outgrows one screen · fable
themes as a cross-tradition filter ("tonight, a story about patience") ·
measuring generated fable length against its target band ·
a faster Haiku "quick tale" mode · share-as-image ·
localisation · accounts and shared libraries · richer TTS voices.
