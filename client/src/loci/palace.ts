/** A sample palace: the first five cranial nerves, placed along a walk through one room. */
export interface Stop {
  at: [number, number, number];
  /** Where it is in the room, as you would say it. */
  spot: string;
  /** What you are learning. */
  answer: string;
  fact: string;
  /** The picture that ties it to the spot. */
  image: string;
}

export const PALACE = {
  title: "Cranial nerves I–V",
  place: "Sample bedroom",
  stops: [
    { at: [-2.798, 0.482, -3.212], spot: "the door", answer: "I · Olfactory", fact: "Smell", image: "Fresh bread on the other side of the door. You smell it before you open it." },
    { at: [-1.234, -0.36, -3.422], spot: "the pillows", answer: "II · Optic", fact: "Sight", image: "A huge open eye stares up at you from the pillow." },
    { at: [2.615, 0.848, -4.704], spot: "the round window", answer: "III · Oculomotor", fact: "Moves most of the eye; lifts the eyelid; narrows the pupil", image: "The round window rolls like an eyeball and turns to follow you." },
    { at: [2.222, -0.654, -4.35], spot: "the sofa", answer: "IV · Trochlear", fact: "Superior oblique: turns the eye down and in", image: "A pulley on the sofa arm drags an eye down and in toward your nose." },
    { at: [1.692, -0.401, -1.909], spot: "the potted plant", answer: "V · Trigeminal", fact: "Feeling in the face; chewing", image: "A three-headed plant, chewing its own leaves." },
  ] as Stop[],
};
