/**
 * The arc model: what a story for the two older age groups is made of.
 *
 * ## How it differs from the wind-down plan
 *
 * `lib/narration-plan.ts` plays a gentle spine and scatters atmospheric pauses
 * through it, because at bedtime a digression is a feature. An arc has no such
 * slack. It is eight fixed steps, in one order, each caused by the one before,
 * and nothing is ever inserted between them. Variety comes from the wording of
 * each step, never from which steps are told.
 *
 * ## The two rules that make it a story
 *
 * 1. The hero is the protagonist. `protagonist` says who {{hero}} is, and the
 *    hook must say so to the listener. In the older tales the typed name was
 *    sometimes only the person being told the story.
 * 2. The hero causes the trouble or makes it worse, and the hero's own choice
 *    ends it. Nobody else rescues the plot.
 *
 * ## What is still off limits
 *
 * Real stakes are allowed: failure, blame, a storm, a friend in difficulty.
 * Death, injury, cruelty played for fun, horror and romance are not.
 * `safetyNotes` records the per-tale decisions so they can be reviewed.
 *
 * Only tales with written arc prose belong here. The beats are the contract
 * that prose was written against, so editing one fails the fingerprint check.
 */

/** The eight steps, in the only order they are ever told. */
export const ARC_STEPS = [
  "hook", // who the hero is, what they want, and the flaw that will cost them
  "trouble", // the event that breaks the ordinary day
  "attempt", // the hero's first answer, shaped by the flaw
  "setback", // that answer makes things worse
  "low", // the hero sees their own part in it, alone
  "turn", // a new idea, and a choice that costs something
  "climax", // the choice is carried out at the point of greatest pressure
  "resolution", // what changed, in the world and in the hero
] as const;

export type ArcStep = (typeof ARC_STEPS)[number];

export interface StoryArc {
  /** The tale this belongs to: an id from any of the three registries. */
  sourceId: string;
  /** Completes the title "<hero> and ...". */
  title: string;
  /** Who {{hero}} is in this story. */
  protagonist: string;
  beats: Readonly<Record<ArcStep, string>>;
  /** Shown to parents under fables, so write them as plain sentences. */
  safetyNotes: readonly string[];
}

export const STORY_ARCS: readonly StoryArc[] = [
  {
    sourceId: "woodland-lantern-ferry",
    title: "the Lantern at the Ferry",
    protagonist: "a young otter, the newest courier in Alderhook, who wants the night post",
    beats: {
      hook: "The young otter courier wants to be trusted with the night post, but puts off one last note for Mavren the lamplighter.",
      trouble: "Fog comes down and the ferry lantern goes out with Tessil the vole aboard and old posts under the water.",
      attempt: "The hero tells nobody and swings a hand lamp from a rock down the bank.",
      setback: "The guide takes the lamp for the lantern and steers at the posts; the hero hides the light and the ferry is adrift.",
      low: "The undelivered note says the lantern needs oil. The hero caused this, and could hide it.",
      turn: "Fog swallows light but not sound. The hero chooses the bell, which will bring everyone out to ask why.",
      climax: "The hero confesses, then rings the ferry in by ear while Mavren refills and lights the lantern.",
      resolution: "The hero owns up to the whole of it, and trust is earned by honesty rather than speed.",
    },
    safetyNotes: [
      "The hero stays on the bank throughout and never enters the water.",
      "Mavren, an adult, handles the oil and lights the lantern.",
      "Everyone aboard comes home unhurt.",
    ],
  },
  {
    sourceId: "woodland-winter-pantry",
    title: "the Winter Pantry",
    protagonist: "a young red squirrel, Orvella's pantry apprentice, who wants to be trusted without being checked",
    beats: {
      hook: "The squirrel apprentice begs to lock the pantry alone and does not push the door to.",
      trouble: "Snow blows in overnight and spoils everything saved for the Winter Supper.",
      attempt: "The hero hides it and asks each neighbor for a basket, with a different fib for each.",
      setback: "The secrecy brings eleven baskets of turnips, and Felwick the dormouse is blamed while the hero says nothing.",
      low: "The door was an accident. Letting Felwick take the blame is a choice.",
      turn: "Orvella once made the same mistake and told the truth. The hero decides to do the same.",
      climax: "In front of the whole hall the hero confesses, clears Felwick, and asks out loud what everyone can spare.",
      resolution: "There is supper. The hero apologises to Felwick in person, and forgiveness is his to give.",
    },
    safetyNotes: [
      "One shared supper is at risk. Nobody faces going hungry.",
      "Felwick is wrongly blamed but never threatened, and is cleared in public.",
    ],
  },
  {
    sourceId: "woodland-woven-bridge",
    title: "the Bridge with a Bend",
    protagonist: "a young fox, the fastest messenger in Larkfen, who never waits for the end of a message",
    beats: {
      hook: "The young fox carries every message between the two sides of the brook, and never hears one out.",
      trouble: "The brook floods on the day of the Spring Gathering, so each side must build half a bridge by sunset.",
      attempt: "The hero races off with only half of Ruvin's instructions.",
      setback: "There are two willows. The halves do not meet, the sides blame each other, and the Gathering is off.",
      low: "The missing words were by the flat stone. The hero left them behind.",
      turn: "The hero confesses, and then listens to the end: the floating halves could swing if both sides pull at once.",
      climax: "The first pull fails. The hero waits, hears the rhythm of the water, and calls the moment.",
      resolution: "The bridge has a bend in it, both sides keep it, and the hero has learned to stop.",
    },
    safetyNotes: [
      "The hero and all the builders stay on dry banks while the water is high.",
      "Ruvin, an adult, tests the bridge before anyone crosses.",
    ],
  },
  {
    sourceId: "woodland-growling-village",
    title: "the Beast Underneath",
    protagonist: "a young pine marten, apprentice to Dunnet the mapmaker, who never looks at anything twice",
    beats: {
      hook: "The young pine marten wants to fill the last blank on the great map: the dark place under Skerrin where a beast growls.",
      trouble: "The snow melts all at once, the growl becomes a roar, and the neighbors load their carts to leave for good.",
      attempt: "With Plum the toad the hero finds a hidden hall of crystal, keeps it back as a surprise, and rolls a boulder into the growling pit without looking in.",
      setback: "The growl stops and the hero is cheered and signs the map in ink. Then the fountain runs dry and the ground shakes in silence.",
      low: "The hero looks twice at last. There was never a beast, only melted snow rushing out, and the hero has put in the plug.",
      turn: "The one other way out runs through the crystal hall, which nobody else has seen. The hero chooses Skerrin.",
      climax: "The hero does not grab the first stone. The hero looks twice, finds the small one that holds up the rest, and lets the river through the hall.",
      resolution: "Skerrin is safe, there is a new waterfall, and the hero has learned which things to draw in pencil.",
    },
    safetyNotes: [
      "There is no beast, and nobody is hurt. Dunnet, an adult, takes the whole village to high ground before the water is let out.",
      "The hero and Plum go underground without a grown-up, because the crack is too narrow for one. They pull the stone from a high, dry ledge beside the way out.",
      "The crystal hall is lost for good, which may make some listeners sad.",
    ],
  },
  {
    sourceId: "cinderella",
    title: "the Unfinished Tune",
    protagonist: "the child who keeps the kitchen fire and plays a mended fiddle in secret",
    beats: {
      hook: "Among the cinders the hero is composing a tune that has no ending yet.",
      trouble: "The Great Hall opens its stage to any player, and Aunt Verity makes sure the hero is left behind.",
      attempt: "The old woman the hero was kind to gives a silver coat and glass slippers until midnight, and the hero plays.",
      setback: "Midnight strikes before the ending. The hero runs and leaves a slipper behind.",
      low: "The slipper fits cousin Odette, and the hero is shut in the scullery.",
      turn: "A shoe can fit anybody, but only one person can finish that tune.",
      climax: "In ashes and with no magic, the hero plays on past the place where the tune always stopped.",
      resolution: "The hero is chosen as themself, and Odette is set free of the lie as well.",
    },
    safetyNotes: [
      "Aunt Verity is unkind but never violent.",
      "There is no romance: the recognition is for the music.",
      "Odette is a person in a false position, not a villain.",
    ],
  },
  {
    sourceId: "lion-and-the-mouse",
    title: "the Promise to the Lion",
    protagonist: "the smallest mouse of ten, who makes enormous promises",
    beats: {
      hook: "The smallest mouse is tired of being told so and sets out to do something enormous.",
      trouble: "The hero runs across a sleeping lion, is caught, and promises to help him one day. He laughs and lets go.",
      attempt: "The hero tries to repay him at once and is no help whatever.",
      setback: "The lion sends the hero home, everybody laughs, and the hero takes the promise back.",
      low: "A storm is coming, the lion is tangled in the gully, and the hero no longer owes him anything.",
      turn: "The hero goes anyway, and from the inside sees that the whole tangle hangs on one knot.",
      climax: "The lion must hold still and trust a mouse while the water rises and the hero gnaws.",
      resolution: "The hero came without owing it, and no longer needs to be loud about being small.",
    },
    safetyNotes: [
      "There are no hunters, nobody set the ropes, and the lion never suggests eating the mouse.",
      "Unlike our bedtime telling, this one has real danger: water rises around the trapped lion. Both of them get clear.",
    ],
  },
  {
    sourceId: "the-gingerbread-man",
    title: "the Great Gingerbread Chase",
    protagonist: "a gingerbread runner, fresh from the oven and faster than everyone",
    beats: {
      hook: "The gingerbread runner bolts from the kitchen while the baker calls that they are not finished.",
      trouble: "The baker, the cat, the cow and the dog give chase, and the hero assumes the worst.",
      attempt: "The hero outruns and insults them one by one until nobody is left.",
      setback: "A river blocks the way and rain begins, and gingerbread softens in the wet.",
      low: "With nobody else to ask, the hero accepts the fox's ride and ends up on his nose in midstream.",
      turn: "The baker was bringing the glaze that keeps out rain. Nobody was chasing the hero to harm them.",
      climax: "The hero asks for help, tempts the fox into singing, and leaps to the baker's paddle.",
      resolution: "The hero is finished at last, apologises, and runs with the others instead of from them.",
    },
    safetyNotes: [
      "The fox wants the glory of the catch. Nobody is bitten or eaten.",
      "The soft toe and lost button are gingerbread damage, repaired at the end, and do not hurt.",
    ],
  },
];

const BY_SOURCE = new Map(STORY_ARCS.map((arc) => [arc.sourceId, arc]));

export function getStoryArc(sourceId: string): StoryArc | undefined {
  return BY_SOURCE.get(sourceId);
}
