#!/usr/bin/env bash
#
# Bake one tale corpus and run everything that has to pass before it ships.
#
# ## Why this script exists
#
# Baking a corpus is seven commands in a specific order, and getting the order
# wrong fails in ways that are not obvious. `corpus-registry:build` has to run
# after the bake or the new corpus is on disk but never imported, so the app
# silently keeps saying the tale is unbaked. `fragments:fingerprint` has to run
# too, because CI checks it and a stale fingerprint fails the build after you
# have already pushed. And the preview step has to be *read*, not just run: the
# last three pull requests each shipped a fragment that contradicted the chosen
# setting. The cause is not selection: only the `place` slot is setting-aware,
# so there is nothing elsewhere for the engine to choose between. It is that a
# place paragraph can relocate the tale, after which the other paragraphs — all
# written for the tale's own world — read as contradictions. The place prompt
# now forbids that, and `npm run vet:settings` measures whether it held.
#
# So this runs the sequence, fails loudly at the first broken step, and ends by
# printing the setting previews and refusing to claim success until a person has
# looked at them.
#
# ## Usage
#
#   export ANTHROPIC_API_KEY=sk-ant-...
#   ./scripts/bake-tale.sh the-frog-king
#   ./scripts/bake-tale.sh the-frog-king --age 6-8 --length medium --variants 6
#   ./scripts/bake-tale.sh the-frog-king --dry-run        # prints prompts, no key, no cost
#   ./scripts/bake-tale.sh the-frog-king --scaffold-binds # writes a binds template, then stops
#   ./scripts/bake-tale.sh cinderella --slot place --force # re-bake one slot of a corpus
#
# `--slot` re-bakes a single slot and merges it into the corpus already on
# disk, leaving every other slot byte-for-byte. It exists because the slots are
# independent, so a prompt fix to one of them should not cost a regeneration of
# all eighteen and should not churn prose a person already read. `--force` goes
# with it whenever the corpus was written in a session rather than by the bake
# script, which is true of every corpus shipped so far.
#
# Needs Node 22 (for --experimental-strip-types, which every script here uses).

# -e: stop at the first failing step rather than running the rest against a
#     half-baked corpus. -u: an unset variable is a bug, not an empty string.
# -o pipefail: a failure inside a pipeline is a failure, which matters because
#     several steps below pipe through tee.
set -euo pipefail

cd "$(dirname "$0")/.."

# ---------------------------------------------------------------- arguments
ID="${1:-}"
shift || true

AGE="6-8"
LENGTH="medium"
VARIANTS="6"
DRY_RUN=""
SCAFFOLD=""
SLOT=""
FORCE=""

while [ $# -gt 0 ]; do
  case "$1" in
    --age)       AGE="$2"; shift 2 ;;
    --length)    LENGTH="$2"; shift 2 ;;
    --variants)  VARIANTS="$2"; shift 2 ;;
    --dry-run)   DRY_RUN="1"; shift ;;
    --slot)      SLOT="$2"; shift 2 ;;
    --force)     FORCE="1"; shift ;;
    --scaffold-binds) SCAFFOLD="1"; shift ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
done

if [ -z "$ID" ]; then
  sed -n '22,30p' "$0" | sed 's/^# \{0,1\}//'
  exit 2
fi

BINDS="data/fragments/${ID}.binds.json"
CORPUS="data/fragments/${ID}.${AGE}.${LENGTH}.json"

say() { printf '\n\033[1m== %s\033[0m\n' "$1"; }

# ------------------------------------------------------------ preflight: id
# Fail on a bad id before spending a single token. `requireSource` throws with
# a message naming both registries, which is a better error than anything this
# script could invent.
say "Checking that '${ID}' is a known tale type or fable"
node --experimental-strip-types --no-warnings -e "
  import('./lib/corpus-source.ts').then((m) => {
    const s = m.requireSource('${ID}');
    console.log('  found:', m.sourceTitle(s), '(' + s.kind + ')');
    console.log('  spine:', m.sourceSpine(s).length, 'beats');
  }).catch((e) => { console.error('  ' + e.message); process.exit(1); });
"

# --------------------------------------------------------- preflight: binds
# The bind bundles are the tale's cast of concrete objects — the helper, the
# gift, the token — and they are deliberately hand-authored, because "make it
# child-friendly" hands the whole judgement to the model on every request while
# a reviewed file makes it checkable in a pull request.
#
# Without them the bake still runs, but every prompt is told "this tale declares
# no bound cast, so refer to no named objects at all", and you get atmosphere
# with the story carved out of it. So this is an error, not a warning.
if [ -n "$SCAFFOLD" ]; then
  if [ -f "$BINDS" ]; then
    echo "Refusing to overwrite the existing ${BINDS}" >&2
    exit 1
  fi
  say "Writing a binds template to ${BINDS}"
  cat > "$BINDS" <<'TEMPLATE'
{
  "_comment": "Replace every placeholder below, then delete this key. introducedAt is the slot where the cast first appears; every bundle must name the SAME keys, so any bundle can answer any fragment. Each object takes 'a' (first mention) and 'the' (every later one), plus 'plural': true when the noun is plural. See cinderella.binds.json for a worked example.",
  "introducedAt": "spine:1",
  "bundles": [
    {
      "companion": { "a": "a TODO", "the": "the TODO" },
      "treasure":  { "a": "a TODO", "the": "the TODO" }
    },
    {
      "companion": { "a": "a TODO", "the": "the TODO" },
      "treasure":  { "a": "a TODO", "the": "the TODO" }
    },
    {
      "companion": { "a": "a TODO", "the": "the TODO" },
      "treasure":  { "a": "a TODO", "the": "the TODO" }
    }
  ]
}
TEMPLATE
  echo "  Edit it, pick key names that suit this tale, then re-run without --scaffold-binds."
  exit 0
fi

if [ ! -f "$BINDS" ]; then
  cat >&2 <<MSG

No bind bundles for '${ID}'.

  Expected: ${BINDS}

Without them every fragment is forbidden from naming any concrete object, so
the bake produces atmosphere with the story carved out of it. Write the file
first:

  ./scripts/bake-tale.sh ${ID} --scaffold-binds

MSG
  exit 1
fi

if grep -q '"_comment"\|TODO' "$BINDS"; then
  echo "ERROR: ${BINDS} still contains the scaffold's TODO placeholders." >&2
  exit 1
fi

say "Bind bundles"
node --experimental-strip-types --no-warnings -e "
  import('./scripts/corpus-files.ts').then((m) => {
    const b = m.readBinds('${ID}');
    console.log('  introducedAt:', b.introducedAt || '(unset)');
    console.log('  bundles:', b.bundles.length);
    console.log('  cast keys:', m.castKeys(b).join(', ') || '(none)');
    if (!b.introducedAt) { console.error('  introducedAt must name a slot'); process.exit(1); }
    if (b.bundles.length < 2) { console.error('  need at least 2 bundles, or every telling names the same objects'); process.exit(1); }
    // Every bundle must offer the same keys: a fragment written against
    // {{companion}} is unusable in a telling whose bundle never defines it.
    const keys = m.castKeys(b);
    for (const [i, bundle] of b.bundles.entries()) {
      const missing = keys.filter((k) => !(k in bundle));
      if (missing.length) {
        console.error('  bundle ' + i + ' is missing: ' + missing.join(', '));
        process.exit(1);
      }
    }
  }).catch((e) => { console.error('  ' + e.message); process.exit(1); });
"

# ------------------------------------------------------------------ the key
if [ -z "$DRY_RUN" ] && [ -z "${ANTHROPIC_API_KEY:-}" ]; then
  cat >&2 <<'MSG'

ANTHROPIC_API_KEY is not set.

  export ANTHROPIC_API_KEY=sk-ant-...

Or sign in with `ant auth login`. To see the prompts without a key and without
spending anything, re-run with --dry-run.

MSG
  exit 1
fi

# ----------------------------------------------------------------- the bake
if [ -n "$DRY_RUN" ]; then
  say "Dry run: printing prompts only"
  npm run --silent fragments:bake -- --id "$ID" --age "$AGE" --length "$LENGTH" --dry-run \
    ${SLOT:+--slot "$SLOT"}
  echo
  echo "Dry run complete. Nothing was written and nothing was spent."
  exit 0
fi

if [ -n "$SLOT" ]; then
  say "Re-baking only the \"${SLOT}\" slot of ${ID} (${AGE}, ${LENGTH})"
  echo "  Every other slot is left exactly as it is on disk."
else
  say "Baking ${ID} (${AGE}, ${LENGTH}, ${VARIANTS} variants per slot)"
  echo "  This makes one model call per slot and takes a few minutes."
fi
npm run --silent fragments:bake -- \
  --id "$ID" --age "$AGE" --length "$LENGTH" --variants "$VARIANTS" \
  ${SLOT:+--slot "$SLOT"} ${FORCE:+--force}

if [ ! -f "$CORPUS" ]; then
  echo "ERROR: the bake reported success but ${CORPUS} does not exist." >&2
  exit 1
fi

# -------------------------------------------------------------- the gates
# Order matters. Audit before anything else, because a corpus that breaks the
# tag contract should not reach the registry at all.
# Note: the audit takes no --id. It walks every file in data/fragments, which
# is the behaviour you want here anyway — a new corpus can break a shared
# invariant, and the audit is cheap.
say "Auditing the tag contract and the safety screen (all corpora)"
npm run --silent fragments:audit

say "Rebuilding the fingerprint (CI checks this)"
npm run --silent fragments:fingerprint

say "Rebuilding the corpus registry (this is what makes it ship)"
npm run --silent corpus-registry:build

say "Typecheck, lint, unit tests"
npm run --silent typecheck
npm run --silent lint
npm run --silent test

# ------------------------------------------------------------ the previews
# The step that has actually caught defects. Run last so it is the final thing
# on screen, and print every setting: the failure mode is a fragment that reads
# fine in isolation and contradicts the chosen place, so it is only visible when
# you read a telling set in a place the fragment did not imagine.
# Phrased the way a parent would type it, not as bare setting ids. `--setting`
# feeds `classifySetting`, which matches whole words against a vocabulary, so
# the bare id "indoor" classifies as "other" while "a warm bedroom" classifies
# as "indoor". Passing the ids would have previewed the wrong thing and looked
# like it worked.
SETTING_PHRASES="indoor:a warm bedroom
garden:the garden at dusk
forest:deep in the forest
meadow:a wide meadow
sea:the rocky shore
snow:deep snow"

PREVIEW_DIR="previews/${ID}.${AGE}.${LENGTH}"
mkdir -p "$PREVIEW_DIR"

# IFS= and -r so a phrase keeps its spaces and nothing is glob-expanded.
while IFS= read -r entry; do
  label="${entry%%:*}"
  phrase="${entry#*:}"
  say "Preview: ${label} (\"${phrase}\")"
  npm run --silent tellings:preview -- \
    --id "$ID" --age "$AGE" --length "$LENGTH" --setting "$phrase" --count 4 \
    | tee "${PREVIEW_DIR}/${label}.txt"
done <<< "$SETTING_PHRASES"

cat <<MSG

------------------------------------------------------------------------
Baked: ${CORPUS}
Previews: ${PREVIEW_DIR}/

Every automated gate passed. The remaining gate is you.

Read the snow and sea previews in particular. A tag can express preference but
not requirement, so a fragment that mentions grass, a garden, green leaves or
bare feet can still be selected for a tale set in snow. That is how all six
defects in 'the-gingerbread-man' were found, after the audit had passed.

Nothing is committed. When the previews read correctly:

  git add data/fragments lib/corpus-registry.ts
  git commit -m "Bake the ${ID} corpus"
  git push -u origin HEAD

Pushing to main deploys to tales.zaherkarp.com automatically.
------------------------------------------------------------------------
MSG
