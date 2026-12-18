import { makeId, newReview, type Palace, type Vec } from "./model";
import { SAMPLE } from "./places";

/** Where to stand to see a spot: a step or two toward it from the door, never past the edge. */
export function standFor(at: Vec, door: Vec, reach: number): Vec {
  const [dx, dz] = [at[0] - door[0], at[2] - door[2]];
  const far = Math.hypot(dx, dz) || 1;
  const step = Math.min(reach, Math.max(0, far - 1.8));
  return [door[0] + (dx / far) * step, door[1], door[2] + (dz / far) * step];
}

type Row = [spot: string, at: Vec, answer: string, fact: string, image: string];

// Functions as taught in introductory anatomy. Compared with OpenStax Anatomy & Physiology 2e, 13.4,
// on 17 Dec 2026; the eye-movement, tear and voice-box details are standard but not in that text.
// Positions read from the sunny flat by casting a ray through each thing in the original picture.
const NERVES: Row[] = [
  ["the French press", [2.669, 1.319, -5.103], "I · Olfactory", "Smell", "Coffee is brewing in the French press. You smell it from the doorway before you see it."],
  ["the brass lamp", [1.193, 1.131, -4.452], "II · Optic", "Sight", "The brass lamp is one huge eye. When it switches on, you can see the whole room."],
  ["the TV", [0.957, 1.674, -4.655], "III · Oculomotor", "Moves the eye up, down and in; lifts the eyelid; narrows the pupil", "On the TV a giant eye rolls up, down and in, opens its lid wide, then squints its pupil to a dot."],
  ["the record player", [0.595, 0.992, -4.9], "IV · Trochlear", "Superior oblique muscle: you need it to look down and in, as when reading or going downstairs", "The tone arm is a pulley. It pulls your gaze down and in toward your nose, as if you were reading the label."],
  ["the bookshelf", [0.512, 2.362, -4.982], "V · Trigeminal", "Feeling in the face; chewing", "Three books fall off the shelf. They tickle your face, then start chewing loudly."],
  ["the balcony doors", [-0.265, 1.735, -5.673], "VI · Abducens", "Lateral rectus: turns the eye outward", "The balcony doors are abducted. They swing outward and drag your eyes out with them."],
  ["the geraniums", [-0.952, 1.652, -7.132], "VII · Facial", "Facial expression; taste on the front of the tongue; tears and saliva", "Every geranium is a little face. They pull faces, weep and drool into the pot."],
  ["the folding chair", [-1.372, 0.678, -5.647], "VIII · Vestibulocochlear", "Hearing and balance", "The folding chair is a giant ear. It hears the whole street, and wobbles on two legs to keep its balance."],
  ["the monstera", [-2.064, 1.244, -4.912], "IX · Glossopharyngeal", "Taste on the back of the tongue; swallowing; feels the touch that sets off the gag reflex", "Each split leaf of the monstera is a throat. A tongue pokes through, and it gags as it swallows."],
  ["the sofa", [-1.456, 0.875, -2.688], "X · Vagus", "Slows the heart; drives digestion; the voice box", "The sofa wanders the room (vagus means wandering), heart thumping slower, singing as it digests a cushion."],
  ["the floor lamp", [-1.582, 1.531, -3.388], "XI · Accessory", "Shrugging the shoulders; turning the head", "The floor lamp shrugs its shoulders and turns its head away from you."],
  ["the rug", [-0.508, 0.03, -4.534], "XII · Hypoglossal", "Moves the tongue", "The rug is one long tongue, licking across the floor."],
];

export function cranialNerves(now = Date.now()): Palace {
  const place = SAMPLE;
  return {
    id: makeId(),
    name: "The twelve cranial nerves",
    place: place.id,
    by: null,
    createdAt: now,
    updatedAt: now,
    memories: NERVES.map(([spot, at, answer, fact, image]) => ({
      id: makeId(), spot, at, answer, fact, image, from: standFor(at, place.door.from, place.reach), review: newReview(),
    })),
  };
}

/** Rooms the app no longer offers. A palace saved in one moves to the default room. */
const RETIRED = new Set(["painted-bedroom"]);

/**
 * Moves a palace out of a retired room. Memories of the example find their new spots in the
 * sample room; anything else is unpinned, to be placed again, rather than left floating where a
 * spot in the old room used to be. Returns the same palace when there is nothing to move.
 */
export function offRetiredRooms(palace: Palace, now = Date.now()): Palace {
  if (!RETIRED.has(palace.place)) return palace;
  const place = SAMPLE;
  const known = new Map(NERVES.map(([spot, at, answer, , image]) => [answer, { spot, at, image }]));
  return {
    ...palace,
    place: place.id,
    updatedAt: now,
    memories: palace.memories.map((memory) => {
      const again = known.get(memory.answer);
      return again
        ? { ...memory, ...again, from: standFor(again.at, place.door.from, place.reach) }
        : { ...memory, spot: "", at: null, from: null };
    }),
  };
}
