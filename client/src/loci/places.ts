import { create } from "zustand";
import type { Vec } from "./model";

export interface Place {
  id: string;
  name: string;
  url: string;
  /** Where you stand when you come in, and what you face. */
  door: { from: Vec; to: Vec };
  credit: string;
  /** How far you can step from where the scene was captured before it smears. */
  reach: number;
  /** Stored the right way up, as Atlas builds them. The Spark sample scenes are stored with y pointing down. */
  upright?: boolean;
}

/**
 * The room to try without making one: a World Labs scene published with the Spark examples,
 * loaded from their address, not copied here.
 */
export const SAMPLE: Place = {
  id: "painted-bedroom",
  name: "Painted bedroom",
  url: "https://storage.googleapis.com/forge-dev-public/painted_bedroom.spz",
  door: { from: [0, 0, 0], to: [0, 0, -1] },
  credit: "Scene by World Labs, from the Spark examples",
  reach: 1.2,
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
}

/** Places made from the site owner's photos, which everyone can walk. */
export const useMadePlaces = create<{ canMake: boolean; made: MadePlace[]; load: () => Promise<void> }>((set) => ({
  canMake: false,
  made: [],
  load: async () => {
    const reply = await fetch("/api/places").catch(() => null);
    if (reply?.ok) {
      const body = await reply.json();
      set({ canMake: body.canMake, made: body.places });
    }
  },
}));

const fromMade = (made: MadePlace): Place => ({
  id: `atlas:${made.id}`,
  name: made.name,
  url: `/api/places/${made.id}/room.spz`,
  // Where the first photo was taken; the origin, looking ahead, if the server didn't say.
  door: made.door ?? { from: [0, 1.6, 0], to: [0, 1.6, -1] },
  credit: "Made from photos with World Labs Atlas",
  reach: 1.2,
  upright: true,
});

export const allPlaces = (made: MadePlace[]): Place[] => [SAMPLE, ...made.filter((m) => m.state === "ready").map(fromMade)];

export function placeOf(id: string, made = useMadePlaces.getState().made): Place {
  return allPlaces(made).find((place) => place.id === id) ?? SAMPLE;
}

/** Phone photos, made small enough to send: JPEG, longest side 1280. */
export async function shrink(file: File): Promise<{ data: string; portrait: boolean }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return { data: canvas.toDataURL("image/jpeg", 0.86), portrait: canvas.height > canvas.width };
}
