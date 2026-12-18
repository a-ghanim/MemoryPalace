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
  place: "Sunny flat",
  stops: [
    { at: [2.669, 1.319, -5.103], spot: "the French press", answer: "I · Olfactory", fact: "Smell", image: "Coffee is brewing in the French press. You smell it from the doorway before you see it." },
    { at: [1.193, 1.131, -4.452], spot: "the brass lamp", answer: "II · Optic", fact: "Sight", image: "The brass lamp is one huge eye. When it switches on, you can see the whole room." },
    { at: [0.957, 1.674, -4.655], spot: "the TV", answer: "III · Oculomotor", fact: "Moves most of the eye; lifts the eyelid; narrows the pupil", image: "On the TV a giant eye rolls up, down and in, opens its lid wide, then squints its pupil to a dot." },
    { at: [0.595, 0.992, -4.9], spot: "the record player", answer: "IV · Trochlear", fact: "Superior oblique: turns the eye down and in", image: "The tone arm is a pulley. It pulls your gaze down and in toward your nose." },
    { at: [0.512, 2.362, -4.982], spot: "the bookshelf", answer: "V · Trigeminal", fact: "Feeling in the face; chewing", image: "Three books fall off the shelf. They tickle your face, then start chewing loudly." },
  ] as Stop[],
};
