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
const NERVES: Row[] = [
  ["the door", [-2.798, 0.482, -3.212], "I · Olfactory", "Smell", "Fresh bread is baking on the other side of the door. You smell it before you open it."],
  ["the bedside table", [-1.93, -0.702, -2.92], "II · Optic", "Sight", "A pair of glasses on the table, with a huge staring eye in each lens."],
  ["the pillows", [-1.234, -0.36, -3.422], "III · Oculomotor", "Moves the eye up, down and in; lifts the eyelid; narrows the pupil", "An eye sewn into the pillow rolls about, opens its lid wide, then squints its pupil to a dot."],
  ["the blue mirror", [-1.734, 0.681, -4.123], "IV · Trochlear", "Superior oblique muscle: you need it to look down and in, as when reading or going downstairs", "A pulley hangs from the mirror, pulling your gaze down toward your nose as if you were reading."],
  ["the sun wheel", [-0.04, 0.565, -5.369], "V · Trigeminal", "Feeling in the face; chewing", "The wheel splits into three spokes. They tickle your face, then start chewing loudly."],
  ["the hanging lamp", [0.14, 0.912, -2.334], "VI · Abducens", "Lateral rectus: turns the eye outward", "The lamp is abducted. It swings out sideways and drags your eyes out with it."],
  ["the barrel cabinet", [0.733, -0.244, -5.419], "VII · Facial", "Facial expression; taste on the front of the tongue; tears and saliva", "A face carved in the barrel pulls faces, weeps and drools."],
  ["the little picture", [1.526, 0, -5.491], "VIII · Vestibulocochlear", "Hearing and balance", "The picture is a giant ear, hung crooked. It rings, and wobbles to keep its balance."],
  ["the round window", [2.615, 0.848, -4.704], "IX · Glossopharyngeal", "Taste on the back of the tongue; swallowing; feels the touch that sets off the gag reflex", "The round window is a throat. A tongue pokes through, and it gags as it swallows."],
  ["the sofa", [2.222, -0.654, -4.35], "X · Vagus", "Slows the heart; drives digestion; the voice box", "The sofa wanders the room (vagus means wandering), heart thumping slower, singing as it digests a cushion."],
  ["the stone on the rug", [0.475, -1.109, -2.638], "XI · Accessory", "Shrugging the shoulders; turning the head", "The stone shrugs its shoulders and turns its head away from you."],
  ["the potted plant", [1.692, -0.401, -1.909], "XII · Hypoglossal", "Moves the tongue", "Every leaf on the plant is a tongue, licking in all directions."],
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
