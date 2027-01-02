# Procedural assembly: a combined Short/Dias architecture

Status: layers 1 and 3 are built, with one tale type's corpus and the audit gate.
The bake script exists but has never run against the live API. See **What building
it changed** at the end: five things in this document were wrong, and the
corrections are recorded there rather than quietly edited in above.

## What problem this solves

A GitHub Pages deployment cannot run `app/api/tale/route.ts`: Pages serves
static files, and the static-export guide in
`node_modules/next/dist/docs/01-app/02-guides/static-exports.md` lists route
handlers that read `Request`, and `cookies()`, as unsupported. Generation must
therefore move from request time to build time.

Baking whole finished stories works but fixes the prose: every child who picks
Cinderella at 6-8 / medium gets the same tale with a different name swapped in.
This document describes the alternative — bake *interchangeable fragments*, and
assemble a telling in the browser — and it does so by combining two bodies of
prior art rather than inventing one.

## The two sources, and what each contributes

**Bruno Dias, Improv** (written for *Voyageur*, a shipped commercial game whose
planet descriptions are recombined from hand-written loose sentences) supplies
the *selection engine*. Its vocabulary, which this design adopts verbatim so
that anyone who knows the prior art can read our code:

| Improv concept  | What it does                                                       |
| --------------- | ------------------------------------------------------------------ |
| `groups`        | A set of interchangeable `phrases` sharing a tag set               |
| `tags`          | Hierarchical markers, each an increasingly specific array          |
| filters         | Functions scoring groups against a world model                     |
| salience formula| How fuzzy the ranking is — top score only, or a band               |
| `bind`          | Freeze a snippet's first selection; later references reuse it      |
| `reincorporate` | Fold a chosen phrase's tags into the model, constraining later picks|
| `audit`         | Per-phrase usage counts, to find over- and under-used fragments    |

**Emily Short, *The Annals of the Parrigues*** and her survey of procedural text
in IF supply the *authorial altitude* and a layer Improv does not have. Two
points from that work drive this design:

1. Match author-written **paragraphs** to salient state. Do not assemble prose
   from clauses. Clause-level assembly is where seams and agreement bugs live.
2. Vary **what is narrated and in what order**, not only how it is worded.
   (Her Room Description Control is the worked example: selecting and ordering
   the information to narrate, rather than always narrating all of it.)

Those two pull against each other at one point, and resolving it is the central
decision here. Improv's machinery is perfectly capable of sub-sentence
composition; Short's advice is that you should not use it that way for prose
you want to read well.

### Decision: paragraph granularity, selection only

Fragments are whole paragraphs. The engine chooses between them and never
composes below the paragraph. Improv's apparatus is used for *selection,
binding and consistency*, never for grammar. Personal details (name, pronouns,
companion, setting) are substituted by a slot layer that the prose fragments
never have to agree with each other about.

## Three layers

### Layer 1 — Narration plan (Short)

A pure function: `(source, ageBand, length) → ordered slot list`. It decides
which beats are told, in what order, and how many expansion slots sit between
them. This is where perceived variety actually comes from, because omission and
reordering change meaning in a way that rewording does not.

The registries already carry the right distinction, and it differs by family:

- **ATU** (`lib/tale-types.ts`): `beats` is the causal spine. All of it plays,
  in order — that is what makes the tale recognisable as its type. The elastic
  is the number of expansion slots and which `signatureElements` get foregrounded
  in them.
- **Fables** (`lib/fables.ts`): the distinction is already explicit and
  documented. `coreBeats` play once, cleanly, and must not repeat for length;
  `expansionBeats` name exactly where growth is invited. The plan reads those
  fields directly rather than inferring anything.

Length drives slot count, not paragraph padding. This preserves the argument
already made in `lib/length.ts`: a fable gets to 1,450 words by building a
world around the kernel, never by re-staging the encounter four times.

### Layer 2 — Tagged fragment store (Dias)

Each slot resolves to a group of paragraph variants. Tag dimensions, each an
array from general to specific, per Improv's convention:

```
['slot', 'spine', '3']            the fourth spine beat
['slot', 'expansion', 'burrow']   a named expansion beat
['age', '6-8']
['tone', 'tender']                from TaleType.tone
['element', 'shimmering-gift']    foregrounds one signatureElement
['setting', 'forest']             selects a variant, rather than substituting text
['carries', 'helper']             introduces a continuity carrier
['concern', 'predation']          fable softening, so the choice is auditable
```

The `concern` dimension matters for review: `FableAdaptation` already records
`concerns`, `preserve`, `soften`, `substitute` and `remove` per fable precisely
so the judgement is reviewable in a pull request rather than delegated to the
model on every request. Tagging fragments with the concern they handle keeps
that property after the move to build time.

### Layer 3 — Seeded selection (Dias, made deterministic)

```
seed = hash(heroName + sourceId + ageBand + length + nonce)
```

Deterministic selection buys three things:

- **Reread.** The same seed replays the same telling, which is what small
  children actually ask for.
- **Cheap library.** A saved entry stores the seed, not the prose.
- **Testability.** Assembly is a pure function of (plan, store, seed).

Three mechanisms from Improv, applied:

- **`bind`** the things that must stay consistent: the helper's identity, the
  token, the companion, the weather. Chosen once at first use, referenced after.
- **`reincorporate`** so that choosing a variant tagged `['element',
  'shimmering-gift']` raises the score of later variants tagged for the same
  element. The telling accrues its own constraints as it proceeds. This is the
  primary defence against seams.
- **Deck draw, not independent random.** Used variant ids persist in
  `localStorage` per source, so a nightly reader exhausts a pool before any
  repeat. This is Ink's distinction between a cycle and a shuffle, and the cycle
  is the right one here: a parent reading every night notices a repeat long
  before they notice exhaustion.

## The oatmeal gate

Kate Compton's 10,000 bowls of oatmeal problem is the thing that would kill
this: ten thousand mathematically unique bowls, one perceived bowl of oatmeal.
Combination count proves nothing. Neither Short nor Dias had to mechanise this
check, because their fragments were hand-written and read as they were written.
Ours are generated in bulk, so the check has to be machinery.

A CI script generates N tellings per source and fails the build on:

- **Dead fragments.** Any variant that never fires across N tellings — a tag
  set unreachable under any plan, which is a data bug.
- **Dominant fragments.** Any variant firing above a threshold share, meaning
  its group is effectively one phrase.
- **Distinctness floor.** A crude pairwise measure between tellings (Jaccard
  over trigram sets is enough) below which the output is oatmeal regardless of
  what the combinatorics say.

This is Improv's `audit` promoted from a debugging aid to a build gate, which is
the one place this design asks more of the technique than its sources did.

## What has no precedent

The assembly half is well-trodden: *Voyageur* shipped on it, *Parrigues* was
written with it, Ink ships the mechanism as language syntax, and Valve's dialog
system (Elan Ruskin, GDC 2012) is the same idea with specificity-ranked rules.

The authoring half is not. In all of that prior art a human wrote the fragments,
and wrote them already knowing they were writing interchangeable pieces — Dias
describes that as a distinctly different activity from writing static prose.
Having a model write them to a tag contract at build time is, as far as I could
find, unproven. The nearest work is Frankentext, which stitches human passages
under a copy-ratio constraint: a different shape.

So the generation prompt is the real risk and the real IP. It has to demand
what a human fragment author knows implicitly: that each variant must be
interchangeable with its siblings, must invent nothing outside its declared
`carries` tags, and must hand off a state the next spine beat can pick up.

## Why not depend on `improv` itself

Reimplement, keeping the vocabulary. Four reasons: the narration plan sits
*above* Improv's world model and would fight it; we need seeded determinism,
which Improv does not promise; a library entry has to serialise the seed; and
the repository is strictly typed where Improv is untyped JS. The engine is on
the order of 150 lines, and it is the part most worth owning.

## Where this lands

| File                              | Role                                            |
| --------------------------------- | ----------------------------------------------- |
| `lib/narration-plan.ts`           | Layer 1. Pure. `(source, age, length) → slots`  |
| `lib/fragments.ts`                | Store types and tag vocabulary                  |
| `lib/assemble.ts`                 | Layer 3. Pure. Seeded selection, bind, reincorporate |
| `data/fragments/<id>.<age>.<len>.json` | Generated, committed                       |
| `scripts/bake-fragments.ts`       | Build-time generation, following `*:build`      |
| `scripts/audit-fragments.ts`      | The oatmeal gate, run in CI                     |
| `lib/stream-client.ts`            | Same signature; replays assembled text          |

`streamTale(req, callbacks, signal)` keeps its exact signature, so every
consumer is untouched, and `lib/mock.ts` already proves that static text
replayed through the word chunker reads as a stream. The `--check` drift guard
pattern exists four times over (`catalogue:build`, `motifs:build`,
`tale-catalogue:build`, `sync:atu`), so the new scripts fit the shape rather
than inventing one.

Deleted along the way: `app/api/tale/route.ts`, `app/api/unlock/route.ts`,
`lib/passcode.ts`, `components/PasscodePrompt.tsx`. With no server key to spend,
there is nothing to protect, and the rate-limiting gap in the README closes by
subtraction.

## Resolved: the parent's free-text fields

This was open question 1, and the way it was posed was wrong. It asked whether
`companions`, `setting` and `lesson` become slot substitutions or tag selectors,
as though it were one decision. It is three, because the fields are three
different kinds of thing.

### `companions` — substitution, plus a tag

A companion is a referentially opaque noun phrase. "a grey cat", "my sister
Mira": any of them drops into `{{companion}}` and the prose stays correct,
because nothing else has to agree with it. Free text survives here intact.

Substitution alone, though, buys a name mentioned once and then forgotten. For a
companion to be worth a form field, fragments have to exist that give it
something to do, and that is what the tag `["carries", "companion"]` selects. So
both: substitution for the name, a tag for the variants that use it. The
precondition filter in `lib/assemble.ts` already drops companion-bearing
fragments when no companion was given.

### `setting` — classified, and spent on one additive paragraph

A setting conditions imagery across a whole telling, so substitution alone is
the one option worse than doing nothing. Drop "the seaside" into one sentence
and the other eight paragraphs still say hearth, lane and cindery grate. That is
a contradiction rather than an omission, and a contradiction is the one failure a
parent reading aloud cannot smooth over.

So a setting is classified into a baked vocabulary by `lib/settings.ts` and
selects a **place paragraph** that then quotes the parent's own words. Three
decisions inside that:

- **A keyword map, not a model.** Classification has to run in a browser,
  offline, and give the same answer every time so a telling still replays from
  its seed. The cost is honest: anything outside the map falls to `"other"`, and
  the vocabulary's reach is exactly that list.
- **One additive slot, not a tag on every slot.** Conditioning every slot on
  the setting multiplies the corpus by the size of the vocabulary for every tale
  type, age band and length — roughly 66 fragments per combination becoming 330.
  One extra slot costs a single pool, about 14 fragments, and makes
  contradiction structurally impossible because no other paragraph commits to a
  place at all. The trade is that a setting colours a telling rather than
  shaping it.
- **`"other"` is a pool, not a rejection.** Words that match nothing still get a
  paragraph, one that quotes them while committing to no imagery, so a typed
  "a spaceship" is visibly honoured rather than silently dropped.

### `lesson` — dropped from the assembly path

Not on cost grounds. The product's own stance is that a tale carries themes
rather than a stated moral: `lib/fable-prompt.ts` says the last words belong to
the wind-down, not to a lesson, and PLAN.md records the decision that fables
carry themes instead of morals. A user-supplied lesson was already in tension
with that, and engineering a theme-tag dimension to serve it would have been the
expensive way to honour a mistake.

`lesson` stays in `lib/schema.ts` and keeps working on the live route. It simply
never becomes a tag or a slot. A test asserts it is not a known placeholder, and
the audit's unknown-placeholder check fails the build if a bake reintroduces it.

Worth recording what it is *not*: the fable registry's `themes` cannot serve as
a ready-made vocabulary here. They are free-form phrases written for human
reading, like "small does not mean useless", and turning them into a controlled
vocabulary is its own curation job.

### Two constraints found by building it

**No preposition before `{{setting}}`.** The parent's words land there verbatim
and their shape is unknown: "Granny's attic" takes "in", "the seaside" takes
"at", and a fragment cannot know which it will get. So every place fragment lets
the words stand alone or follow a comma, a colon or a copula. The bake prompt
now says so explicitly.

**Earliest match wins, not first in the id order.** The first classifier took
the first setting in `SETTING_IDS` order, and that was wrong rather than merely
arbitrary: "the long field behind the house" classified as indoor, because
"house" is an indoor word and indoor sorts first, so a meadow story would have
got a cosy-room paragraph. Reading position is the better rule, because in these
phrases the place comes first and trailing material is landmarks. It also fixes
"a snowy hillside", which the old rule read as meadow.

## Why no CI secret is needed

The bake runs off CI — on a maintainer's machine, with their own key, committed
as data — which is the arrangement `catalogue:build`, `motifs:build` and
`sync:atu` already use. CI runs the `--check` twins and holds no secrets. A
Claude API key could not be a network secret even if we wanted one there: none is
ever attached to a request to `api.anthropic.com`.

That arrangement is only trustworthy if CI can notice a corpus that has gone
stale against the registry, and for a while it could not. Rewriting Cinderella's
second beat to "A talking fox arrives with a riddle and three brass keys" left
everything green: 12/12 slots, 51 fragments, none dead, distinctness unchanged,
281 tests passing. Slot ids are positional (`spine:0`..`spine:4`), so coverage
still lined up while every `spine:1` paragraph described a beat that no longer
existed.

`lib/fingerprint.ts` closes it. Each corpus carries a digest per registry input
it was baked from — beats, tone, signature elements, identity, the age
guidance, the length target, the setting vocabulary, the reviewed cast's keys —
and `npm run fragments:fingerprint` recomputes them in CI. Per-part digests
rather than one hash, so a failure says *what* moved: "beats changed in the
registry since this corpus was baked (2026-10-08)".

Two details worth keeping:

- **Order matters where it is load-bearing and not elsewhere.** Beats are
  ordered, because swapping two attaches every spine fragment to the wrong one
  even though the set is identical. Signature elements are unordered, because
  they become tags and only membership decides what is reachable.
- **`--write` is a claim, not a mute button.** It records that a person has read
  the corpus against the current registry and it still fits, exactly as
  `catalogue:build` is run deliberately rather than to quiet `catalogue:check`.
  When the beats have moved further than the prose can absorb, the honest move
  is a rebake.

## Three structures, measured side by side

The fable family had never been exercised: the audit skipped it outright, and
the bake and the preview were ATU-only. All three now dispatch through one
`scripts/corpus-source.ts`, and `data/fragments/lion-and-the-mouse.6-8.medium.json`
is the first fable corpus. What the contrast actually looks like, measured
rather than asserted:

| | Cinderella<br>ATU 510A, Tales of Magic | The Gingerbread Man<br>ATU 2025, Formula Tales | The Lion and the Mouse<br>Aesopic fable |
| --- | --- | --- | --- |
| Spine | 5 `beats` | 5 `beats` | 5 `coreBeats` |
| Expansions | positional | positional | named and ordered |
| Flavour tag | `tone` | `tone` | first of `themes` |
| Cast carried by binds | gift, token, helper | **refrain**, runaway, chasers | the tangle |
| Fragments | 51 | 51 | 47 |
| Words per telling | 487-573 (target 600) | 579-661 (target 600) | 1,011-1,112 (band 900-1,200) |
| Distinct plan shapes | 48 | 48 | **2** |
| Distinct tellings | 1,574,640 | 1,574,640 | 708,588 |
| Mean pairwise similarity | 0.133 | **0.145** | 0.207 |

The plan-shape column is the finding. From a corpus of almost the same size, the
ATU family produces 24 times more running orders, because two of its four
expansion slots are chosen per telling and one of four signature elements is
foregrounded. A fable at medium length always runs all four of its expansions,
in their authored order, and has no elements at all — so the only thing that
varies is which variant fills each slot. Its authored expansions buy narrative
coherence and spend plan variety to get it, and the similarity figures show the
price.

### A Formula Tale's form is a bind, and raises similarity on purpose

ATU 2025 is structurally identical to ATU 510A by every count above except one.
Same spine length, same positional expansions, same 48 plan shapes, the same
1,574,640 tellings from the same 51 fragments. Its similarity is nonetheless
higher, and that is the form working rather than the corpus failing.

A Formula Tale *is* its repetition. The registry says so: spine:1 goes off "with
a merry little rhyme", spine:3 is "the refrain repeats and slows", and two of
its four signature elements are "a repeating, sing-song refrain" and "a growing
parade of gentle chasers". Variants are written independently, so three variants
of spine:1 and three of spine:3 would each invent their own rhyme and the form
would collapse.

`binds` turns out to be exactly the mechanism, with no engine change at all. A
refrain is a bind whose value is a sentence rather than a noun phrase, and a
plain string needs no inflection. The parade is the same problem in the other
grammar — introduced once, referred back to twice — which is what the
introduction and later-mention forms already do. The mechanism built for a
glass slipper carries a cumulative tale unmodified.

**Which means the distinctness floor cannot be read naively.** The refrain is
shared text by design, appearing at least twice in every telling, so it pushes
measured similarity up. Tighten the floor far enough and the gate would reject a
Formula Tale for having the form the registry asks for. The gate measures
repetition; it cannot tell oatmeal from a refrain.

### Two things only reading caught

**In a fable the child cannot be the protagonist.** An ATU type's `{{hero}}` is
the hero; the registry fixes a fable's cast as a lion and a mouse. So in this
corpus `{{hero}}` appears only in the opener and the coda, as the listener, and
no spine paragraph uses the child's pronouns. Nothing in the engine enforces
that — it is a property of the family that a corpus author has to know.

**A typed setting cannot relocate a fable.** ATU beats are abstract ("a warm,
twinkling gathering"), so a setting can move the whole tale. A fable's
expansion beats name concrete terrain, so moving the story to the seaside would
contradict the registry. This corpus resolves it by making the place paragraph
say where the *listener* is rather than where the story happens.

### And one the length check caught

`lib/length.ts` gives the fable family explicit bands where the folktale family
has only a target, because its whole length argument is architectural. Nothing
verified that until now; PLAN.md had "measuring generated fable length against
its target band" in its backlog since the family shipped. The audit now checks
it, and caught this corpus at 758-872 words against a 900-word floor on its
first run. The paragraphs were ~70 words where 11 slots at a 1,050-word target
need ~95.

## The static deployment, and what it cost

The whole architecture exists to make a GitHub Pages deployment possible, so
it is worth recording what the last step actually took once the three layers
were in place. The answer is: very little, which is the evidence that the
layering was right.

`lib/tell.ts` is the entire generator — resolve the source, load the corpus,
plan, assemble — and it is about forty lines, because the work was moved
rather than removed. `lib/tale-stream.ts` keeps the callback interface the
page already listened on, so the reveal, the stop button and the error copy
all kept working with no change to either. What went away:

| Removed | Why it cannot exist in an export |
| --- | --- |
| `app/api/tale/route.ts` | A route handler that reads `Request` |
| `app/api/unlock/route.ts` | Same, plus `cookies()` |
| `lib/passcode.ts`, `components/PasscodePrompt.tsx` | The gate existed to stop strangers spending the API budget. There is no budget and no server secret to gate. |

Three things were not obvious in advance and each cost a build or a test run:

1. **`app/manifest.ts` is a route handler.** It compiles to one, so an export
   refuses it until it declares `export const dynamic = "force-static"`. The
   build fails outright, which is the good case.

2. **`trailingSlash` is required, and it broke the service worker.** Pages
   serves `/browse/` from `/browse/index.html` and has no rewrite layer, so
   without it every route but the index 404s *once deployed* while working
   perfectly under `next dev`. Turning it on then made the worker cache a 308
   redirect for `/library`, and WebKit rejects a cached redirect served for a
   navigation — so the offline reopen on an iPhone, the one case the worker
   exists for, failed. The shell routes now carry trailing slashes and the
   worker version is bumped so installed copies rebuild their cache.

3. **The corpora must be code-split, and that forces a generated registry.**
   A static `import` of every corpus puts all of them in the first-load
   bundle: a parent downloading every story to read one. A bundler can only
   split a chunk whose specifier is literal, so `lib/corpus-registry.ts` is
   generated from the directory by `scripts/build-corpus-registry.ts` and
   checked in CI. Each corpus is its own ~24KB chunk, fetched when its tale is
   picked. Verified in a browser against the built export: pressing Generate
   fetches the corpus chunk and nothing else.

The deployment is also, incidentally, offline-capable in a way the API version
could never be. A generated story needed the network by definition; an
assembled one needs a corpus the service worker has already cached, so the
e2e suite now proves a tale can be told on a phone with no signal.

### Fragment ids are not unique across corpora

Worth recording because the first version of the device's read history assumed
they were. They are `<slot>#<group><n>`, and the slot vocabulary is shared, so
the three shipped corpora hold 149 fragments between them and only **65
distinct ids** — Cinderella and The Gingerbread Man share 49 of 51. A flat
history therefore made reading one tale mark most of another as already seen.

The same code had a second fault behind the first: it de-duplicated before
applying its cap, so the list converged on those 65 ids, never reached the cap,
and never expired anything. After a few readings every candidate in a slot was
"used", `assemble` fell back to an unrestricted draw, and the cycle silently
stopped being a cycle.

`lib/seen-fragments.ts` now keys history per corpus and per slot, and bounds
each slot at `poolSize - 1` using the `poolSize` that `assemble` already
reports in `Choice`. That bound is what makes it a cycle rather than an
approximation of one: at least one option in every slot is always unseen, so
the deck can never degrade to a shuffle.

### What the fallback admits

Corpora are baked per (tale, age band, length), and only `6-8`/`medium`
exists. `lib/corpus-store.ts` falls back to another variant *of the same tale*
and reports that it did, so the UI can say so. The fallback deliberately never
crosses tales: serving Cinderella to a request for Hansel and Gretel is not a
degraded answer, it is the wrong story.

The honest numbers as this lands: **208 tale types in the catalogue, 3 with a
corpus.** Every other pick reaches a "not written yet" message. That is the
real state of the project, and the picker shows the full catalogue rather than
hiding it, because the gap is the next piece of work and not something to
disguise.

## Open questions

1. **The additive-place design is weaker than PR #18 claimed.** That PR argued
   one additive place paragraph makes contradiction "structurally impossible
   because no other paragraph commits to a place". That is false, and reading a
   Formula Tale telling is what exposed it: the place paragraph put the house by
   the seaside and routed the chase onto sand, and two paragraphs later an
   expansion described the dust of the lane and the noise coming back off the
   hedges. Cinderella's corpus has the same shape of problem — its expansions
   name a kitchen, a garden and a gate.

   Contradiction is not impossible, only avoidable, and avoiding it is a
   constraint on how every *other* paragraph is written: place-neutral
   everywhere except the place slot. The gingerbread place pool is rewritten to
   locate the house and the evening without directing the chase, which removes
   the direct contradiction, but the expansions still carry the tale's own
   furniture.

   Snow made it sharper still. With `--setting snow` the place paragraph put
   everything outside under white, and an expansion two paragraphs later
   described cow parsley at the sides of the lane and warm dust in the ruts.
   That is not a nearby-landscape mismatch, it is incompatible weather. Those
   pools are now weather-neutral — the lane, the hedges and the gate stay,
   because a lane under snow is still a lane; the cow parsley, the warm dust,
   the midges and the swifts are gone.

   **And the obvious better fix is blocked by the engine, which is the thing
   worth knowing.** Adding a snow-tagged variant alongside a generic one does
   not work, because `scoreGroup` treats an absent category as neutral:

   | Telling's model | snow-tagged group | generic group |
   | --- | --- | --- |
   | `setting=snow` | score 5 | score 3 |
   | `setting=garden` | **excluded** | score 3 |
   | no setting at all | score 3 | score 3 |

   The first two rows are right. The third is the trap: with no setting typed,
   a paragraph written for snow ties with the generic one and can be selected
   for a telling that never mentioned snow. Neutrality is documented above as a
   feature, and it is one — it is what lets an element-tagged fragment sit in
   the pool for a telling that decided nothing about elements. But it means a
   tag can express a preference and cannot express a requirement.

   So the real options are: write every non-place paragraph place- and
   weather-neutral, losing a good deal of concrete imagery, which is what both
   ATU corpora now do and what five separate pools have been rewritten to
   achieve; or give the engine a way to mark a tag *required*, after which
   setting-conditioned variants become possible and cost four fragments per
   conflicting pool rather than the ~66-to-~330 blowup #18 priced. The second
   is a small engine change and probably the right one. Nothing detects the
   problem automatically either way, because it is semantic.

   **There is a third option, and measuring the three shipped corpora says it
   is the better one.** `npm run vet:settings` assembles one telling per
   setting from a single seed, so the setting is the only varying input, and
   reports what changed. Three things it found:

   - Exactly one slot responds to the setting, in all three corpora: `place`.
     Every setting-tagged group in the repository is in that slot. So a
     required-tag mechanism has nothing to select between outside `place` — it
     would empty pools rather than fix them. Do not build it for this problem.
   - The three corpora independently chose three different meanings for
     "setting", and two of them are immune to the contradiction by
     construction. Cinderella's place paragraphs treat the setting as the
     *story's* location ("The place was deep snow, and the whole of it
     hushed"), and contradict. Gingerbread's hold the tale's world fixed and
     put the setting outside a threshold ("Cold out there, warm in here, and a
     door in between"). Lion's name the setting as the *listener's* place and
     say outright that the tale's world differs ("Deep snow, which the lion
     would not understand at all. His grassland is warm even at night").
   - A purely lexical gate would therefore be wrong. Lion's pool has 21 of 33
     non-place fragments mentioning grass or dust, and every one is correct,
     because its place paragraphs already told the listener the grassland is
     the lion's. Cinderella has one, and it is a real defect. The flag count
     is a reading aid, not a finding.

   So the fix is in the prompt, not the engine: `scripts/bake-fragments.ts`
   now requires the reconciling framing of every place paragraph — the setting
   is where the listener is, the tale keeps its own world, and the paragraph
   joins them by contrast, by a threshold, or by naming what stays constant.
   That removes the contradiction class by construction rather than by
   selection, and it costs nothing at assembly time. Re-baking `place` alone
   with `--slot` carries it into a corpus for seven calls rather than eighteen.

   What this does *not* fix: the woodland pilots have no `place` slot at all,
   so a typed setting has nowhere to land. The form tells the parent their
   setting is fixed, so it is honest, but `vet:settings` reports it rather
   than letting it pass as a success.

2. **Fable expansion beats encode a spine position the plan cannot see.**
   `expansionBeats` are ordered relative to each other, but their anchor in the
   spine is not declared, and the plan assigns them to insertion points
   mechanically. For The Lion and the Mouse that put "the long warm walk across
   the grassland at dusk to reach the lion's hill" immediately after the mouse
   is released — when she is already at the hill — and "...while the ropes are
   gnawed" two beats before any rope exists. This corpus works around it by
   writing those pools position-safe, keeping the terrain and the hour and
   dropping the errand, which is the same discipline ATU expansions already
   follow. The proper fix is to declare the anchor: an `after` index per
   expansion beat in `lib/fables.ts`, which the plan would honour instead of
   distributing them evenly. That is a schema change to a shipped registry
   across 11 fables, so it wants its own decision.
3. **Motif selection.** `motifCodes` in `lib/schema.ts` lets an ATU request ask
   for up to three Thompson motifs. It has the same shape as the signature
   elements — a bounded, validated vocabulary — so it most likely becomes a tag
   dimension rather than a slot. Not decided, and not urgent: no corpus is baked
   for it either way.
4. **Variant count per slot.** Six is a guess. The audit gate measures whether
   it is enough; nothing else will.
5. **Fragment budget.** 208 ATU types plus 11 fables, times 3 age bands, times
   3 lengths, times slots, times variants, plus the place pool's seven settings.
   The incremental nightly bake makes this affordable over time but the total is
   worth costing before starting.
