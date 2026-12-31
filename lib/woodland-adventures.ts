/** Original, fictional story patterns, not folklore or adaptations of published tales. */
export interface WoodlandAdventure {
  id: string;
  title: string;
  emoji: string;
  setup: string;
  /** Who {{hero}} is. Every opener must say so, or the tale has no protagonist. */
  protagonist: string;
  themes: readonly string[];
  coreBeats: readonly string[];
  expansionBeats: readonly string[];
  adaptationNotes: readonly string[];
}

export const WOODLAND_ADVENTURES: readonly WoodlandAdventure[] = [
  {
    id: "woodland-lantern-ferry",
    title: "The lantern at the ferry",
    emoji: "🏮",
    setup: "A small courier and a friend help a missing lamplighter return a warm light to a rainy river crossing.",
    protagonist: "a young otter, the village courier of Alderhook",
    themes: ["kindness", "noticing", "working together"],
    coreBeats: [
      "The little courier notices that the ferry lantern has gone dark and waits safely on the bank.",
      "A friend helps the courier follow clues along the dry path away from the water.",
      "They find the missing lamplighter sheltered from the rain and offer help.",
      "Together they return to the landing; the lamplighter relights the lantern while the younger helpers work at safe tasks.",
      "The ferry guide carries neighbors safely across and everyone returns home.",
    ],
    expansionBeats: [
      "Riverside market comforts, giving a glimpse of ordinary woodland life without moving the plot.",
      "Paper boat memories, on dry ground or indoors; a warm detail rather than a new investigation.",
      "Rain shelter sounds and textures, an atmospheric pause without advancing the search.",
    ],
    adaptationNotes: [
      "This is an original nonviolent woodland mystery for ages six to eight.",
      "The ferry stays moored until an adult guide says the crossing is safe.",
      "The search remains on the dry path; children do not light fires or enter the river.",
      "The story ends at home, with the steady light on quiet water and a calm goodnight.",
    ],
  },
  {
    id: "woodland-winter-pantry",
    title: "The winter pantry",
    emoji: "🥣",
    setup: "A young pantry helper discovers that the village gathering needs more ingredients and brings neighbors together around a shared winter supper.",
    protagonist: "a young red squirrel, Orvella's helper at the pantry",
    themes: ["generosity", "resourcefulness", "belonging"],
    coreBeats: [
      "The pantry helper and keeper notice that the shared soup ingredients will not stretch to every guest.",
      "The helper checks the pantry ledger and visits willing neighbors to find what they can spare.",
      "Gardeners and cooks contribute different ingredients while keeping enough for their own households.",
      "Adults prepare enough soup while younger helpers wash vegetables and set the table safely.",
      "Every guest has a warm bowl, and the neighbors make a plan to replenish the shared pantry."
    ],
    expansionBeats: [
      "Herb garden memories, an atmospheric recollection of summer, without adding ingredients to the plot.",
      "Kneading bread memories, a comforting recollection of ordinary baking rather than a new cooking task.",
      "Arranging the table customs, a quiet detail about hospitality that may appear before or after any early beat."
    ],
    adaptationNotes: [
      "This original nonviolent tale features a shared meal, not a threat of hunger or an emergency.",
      "Neighbors offer freely what they can spare; nobody is pressured, and children need not solve scarcity alone.",
      "Adults handle knives, stoves and hot pots; younger helpers have supervised cool tasks.",
      "End with a replenished pantry, a satisfied village, and a quiet goodnight."
    ],
  },
  {
    id: "woodland-woven-bridge",
    title: "The bridge of woven reeds",
    emoji: "🌾",
    setup: "Two groups preparing a spring gathering are separated by a swollen brook, and a young helper brings their ideas together for a safe reunion.",
    protagonist: "a young fox who carries messages in Larkfen",
    themes: ["listening", "patience", "cooperation"],
    coreBeats: [
      "Spring rain makes a brook too high for the usual stepping stones; both groups stay on safe dry banks.",
      "The young helper listens to both groups through adult messengers, who use the safe higher path.",
      "Adult builders prepare a proper footbridge while younger helpers collect reeds on dry ground and weave decorative panels.",
      "Adults inspect and open the sturdy footbridge after the water settles; the neighbors cross safely together.",
      "The groups exchange handmade gifts and finish their spring gathering in one place."
    ],
    expansionBeats: [
      "Pattern-making memories, a reflective pause about colors and shapes, without altering the bridge's construction.",
      "A song composed for spring, recalled or imagined rather than performed as a new event.",
      "First crossing traditions, an atmospheric recollection of earlier safe village walks."
    ],
    adaptationNotes: [
      "An original nonviolent woodland tale about a delayed spring gathering rather than a flood rescue.",
      "Nobody enters high water or crosses the blocked stepping stones.",
      "Adults design, build, load-check and authorize the crossing; reeds are decorative, not structural.",
      "Children work on dry ground; the final crossing is adult-supervised, and the story ends at home."
    ],
  },
];

export const WOODLAND_ADVENTURE_IDS = WOODLAND_ADVENTURES.map((story) => story.id);

export function getWoodlandAdventure(id: string): WoodlandAdventure | undefined {
  return WOODLAND_ADVENTURES.find((story) => story.id === id);
}
