import type { TaleRequest } from "./schema";
import { getTaleType } from "./tale-types";
import { getAtuEntry } from "./atu-index";
import { getFable } from "./fables";

/**
 * A deterministic, offline stand-in for the Claude storyteller.
 *
 * Enabled via the MOCK_TALE=1 environment variable so the app can be run,
 * demoed, and end-to-end tested without an ANTHROPIC_API_KEY. It honours the
 * output contract (H1 title first) and the wind-down arc so the UI behaves
 * exactly as it would with a real story.
 */
export function buildMockTale(request: TaleRequest): string {
  if (request.kind === "woodland-adventure") throw new Error("Use the original woodland adventure corpus.");
  const label =
    request.kind === "fable"
      ? (getFable(request.fableId)?.title ?? "Bedtime")
      : (getTaleType(request.taleTypeId)?.label ??
        getAtuEntry(request.taleTypeId)?.title ??
        "Bedtime");
  // Fable titles are noun phrases ("The Lion and the Mouse"), and the mock's
  // own title template already supplies an article.
  const shortLabel = label.replace(/^The\s+/i, "");
  const hero = request.heroName || "the little one";
  const setting = request.setting?.trim();
  const where = setting ? ` in ${setting}` : " in a snug little room";

  return `# ${hero} and the Sleepy ${shortLabel}

Once, when the sky had pulled its softest blanket of stars across the world, ${hero} was wide awake${where}. The lamp glowed the colour of warm honey, and everything felt calm and kind.

"Tonight," whispered the night, "there is a small and gentle wonder just for you." And so there was. ${hero} followed it on tiptoe, past the curtains and into a gentle story in the shape of "${label}".

There were quiet friends to meet and small, kind things to do. Nothing was scary, and nobody was ever in any real trouble. Every little worry was met with a soft word and a softer smile, until it drifted away like a dandelion seed.

Slowly, ever so slowly, the story began to hush. The lights dimmed to the glow of a single candle. The sounds grew smaller — a distant, sleepy hum. ${hero}'s eyes felt heavy and warm.

Back in the snug little room, the blanket was soft and the pillow was cool. ${hero} yawned a wide and wonderful yawn.

Goodnight, ${hero}. Goodnight, little wonder. Goodnight, stars. Sleep now, and dream of gentle things.`;
}
