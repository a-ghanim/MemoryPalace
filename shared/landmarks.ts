/**
 * The objects that hold memories, in walking order. The nth memory sits on the nth object,
 * so a memory trick can be written about the thing it will be seen on.
 */
export const LANDMARKS = [
  "pedestal",
  "treasure chest",
  "statue",
  "bookstand",
  "throne",
  "vase",
  "mirror",
  "globe",
] as const;

export type Landmark = (typeof LANDMARKS)[number];

export function landmarkFor(index: number): Landmark {
  return LANDMARKS[index % LANDMARKS.length];
}
