import type { SavedTale } from "./library";
import ferry from "@/data/ready-stories/woodland-lantern-ferry.json";
import pantry from "@/data/ready-stories/woodland-winter-pantry.json";
import bridge from "@/data/ready-stories/woodland-woven-bridge.json";
import cinderella from "@/data/ready-stories/cinderella.json";
import gingerbread from "@/data/ready-stories/the-gingerbread-man.json";
import lion from "@/data/ready-stories/lion-and-the-mouse.json";

export type ReadyStory = Omit<SavedTale, "id" | "createdAt"> & { id: string };

function group(id: string, label: string, entries: typeof ferry) {
  // This shipped, synthetic collection is static. IDs are local to the
  // collection and must never be mistaken for device-local saved tale IDs.
  const stories: ReadyStory[] = entries.map((entry, i) => ({
    ...entry,
    ageBand: "6-8",
    length: "medium",
    id: `${id}-${i + 1}`,
  }));
  return { id, label, stories };
}

export const READY_GROUPS = [
  group("woodland-lantern-ferry", "The lantern at the ferry", ferry),
  group("woodland-winter-pantry", "The winter pantry", pantry),
  group("woodland-woven-bridge", "The bridge of woven reeds", bridge),
  group("cinderella", "Cinderella", cinderella),
  group("the-gingerbread-man", "The Gingerbread Man", gingerbread),
  group("lion-and-the-mouse", "The Lion and the Mouse", lion),
];

export const READY_STORY_COUNT = READY_GROUPS.reduce((n, g) => n + g.stories.length, 0);
