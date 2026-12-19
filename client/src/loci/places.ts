import { create } from "zustand";
import type { Vec } from "./model";
import type { FloorMap } from "./floor";
import { FLAT_FLOOR } from "./flatFloor";

export interface Place {
  id: string;
  name: string;
  url: string;
  /** Where you stand when you come in, and what you face. */
  door: { from: Vec; to: Vec };
  credit: string;
  /** How far you can step from where the scene was captured before it smears. */
  reach: number;
  /** How close a stop takes you to its spot, in metres. 1.8 when left out. */
  near?: number;
  /**
   * Half the angle, around the way the photo looked, in which the room is sharp. Turning further
   * shows what Atlas imagined behind the photo, which smears, so the view stops there. Left out
   * when the room was made from photos all the way round.
   */
  sharp?: number;
  /** The picture the room was made from, shown blurred while the room opens. */
  poster?: string;
  /** Stored the right way up, as Atlas builds them. The Spark sample scenes are stored with y pointing down. */
  upright?: boolean;
  /** Where you can walk, made from the room by scripts/floor-map.mjs. Without one you only go stop to stop. */
  floor?: FloorMap;
}

/**
 * The room to try without making one: a flat in an old European building on a sunny morning.
 * The picture was made with OpenAI's image model to Abdou Ghanim's direction, and World Labs Atlas
 * built the room from that one picture on 18 Dec 2026, then again at full quality from the same views
 * on 19 Dec (1.4 million of its 2 million splats, to stay under Pages' 25 MB file limit): sharp toward
 * the balcony, invented and softer behind you. Atlas's world is Y-up with the floor near 0; the picture was
 * taken from the origin, looking along -Z.
 */
export const SAMPLE: Place = {
  id: "sunny-flat",
  name: "Sunny flat",
  url: "/sample/flat.spz",
  // Aimed between the soft sofa in the foreground and the guessed ceiling, both just out of view. Tilted
  // 0.7° down; at 54° high the view spans 27° up to 28° down, inside the 32° the photo saw.
  door: { from: [0, 1.35, -1], to: [0, 1.3, -5] },
  credit: "Room by World Labs Atlas, from an AI-generated picture",
  poster: "/sample/flat-poster.jpg",
  // The full build holds up further in, so a stop takes you up to 3.2 m in and 1.5 m from its spot (closer, the TV and the monstera fill the view).
  reach: 3.2,
  near: 1.5,
  // No sharp cone: the full build of 19 Dec holds together all the way round, up to the ceiling
  // and down to the floor, so the view turns freely. The draft before it smeared past about 55°.
  upright: true,
  floor: FLAT_FLOOR,
};

export interface MadePlace {
  id: string;
  name: string;
  state: "posing" | "imagining" | "building" | "ready" | "failed";
  quality: "draft" | "full";
  error: string | null;
  note?: string;
  /** Where the first photo was taken, as the server works it out. */
  door?: { from: Vec; to: Vec } | null;
  /** Made by whoever is looking. */
  mine?: boolean;
  /** The site owner's, which everybody can walk. A visitor's own room is theirs alone. */
  shared?: boolean;
  /** Where to get the small picture the room was made from, if it was kept. Absent for rooms made before that. */
  poster?: string;
}

export type MakerRole = "owner" | "visitor" | null;

/**
 * Places made with World Labs Atlas: the site owner's, which everyone can walk, and your own.
 * The owner makes them from many photos; a visitor makes one a day from one photo.
 */
export const useMadePlaces = create<{ canMake: boolean; role: MakerRole; limit: string | null; limitWho: "you" | "everyone" | null; made: MadePlace[]; preferred: string | null; prefer: (id: string | null) => void; load: () => Promise<void> }>((set) => ({
  canMake: false,
  role: null,
  limit: null,
  limitWho: null,
  made: [],
  /** The room New palace starts on, set by "Make a palace in it". */
  preferred: null,
  prefer: (id) => set({ preferred: id }),
  load: async () => {
    const reply = await fetch("/api/places").catch(() => null);
    if (reply?.ok) {
      const body = await reply.json();
      set({ canMake: body.canMake, role: body.role ?? null, limit: body.limit ?? null, limitWho: body.limitWho ?? null, made: body.places });
    }
  },
}));

export const isWorking = (m: MadePlace) => m.state === "posing" || m.state === "imagining" || m.state === "building";

const fromMade = (made: MadePlace): Place => ({
  id: `atlas:${made.id}`,
  name: made.name,
  url: `/api/places/${made.id}/room.spz`,
  // Where the first photo was taken; the origin, looking ahead, if the server didn't say.
  door: made.door ?? { from: [0, 1.6, 0], to: [0, 1.6, -1] },
  credit: made.mine && !made.shared ? "Made from your photo with World Labs Atlas" : "Made from photos with World Labs Atlas",
  reach: 1.2,
  // A visitor's room is a draft from one photo, so it is sharp only around it.
  sharp: made.mine && !made.shared ? 0.92 : undefined,
  upright: true,
  poster: made.poster,
});

export const allPlaces = (made: MadePlace[]): Place[] => [SAMPLE, ...made.filter((m) => m.state === "ready").map(fromMade)];

export function placeOf(id: string, made = useMadePlaces.getState().made): Place {
  return allPlaces(made).find((place) => place.id === id) ?? SAMPLE;
}

/** A picture drawn into a JPEG whose longest side is `side` at most. */
function jpeg(bitmap: ImageBitmap, side: number, quality: number) {
  const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return { data: canvas.toDataURL("image/jpeg", quality), portrait: canvas.height > canvas.width };
}

/** Phone photos, made small enough to send: JPEG, longest side 1280, and a 640 px copy to keep as the room's picture. */
export async function shrink(file: File): Promise<{ data: string; portrait: boolean; poster: string }> {
  const bitmap = await createImageBitmap(file);
  const photo = jpeg(bitmap, 1280, 0.86);
  const poster = jpeg(bitmap, 640, 0.7).data;
  bitmap.close();
  return { ...photo, poster };
}
