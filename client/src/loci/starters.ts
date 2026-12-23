import { makeId, newReview, type Palace, type Vec } from "./model";
import { SAMPLE, type Place } from "./places";
import { Floor, type FloorMap } from "./floor";
import { LANGUAGES } from "./languages";

/** Where to stand to see a spot: up to `reach` toward it from the door, and no nearer to it than `near`. */
export function standFor(at: Vec, door: Vec, reach: number, near = 1.8): Vec {
  const [dx, dz] = [at[0] - door[0], at[2] - door[2]];
  const far = Math.hypot(dx, dz) || 1;
  const step = Math.min(reach, Math.max(0, far - near));
  return [door[0] + (dx / far) * step, door[1], door[2] + (dz / far) * step];
}

const floors = new WeakMap<FloorMap, Floor>();

/**
 * Where to stand to see a spot in this place. In a room you can walk, that is on the free floor
 * nearest the spot `standFor` gives, so a stop never puts you against a wall or over the sofa,
 * and you can walk on from every stop.
 */
export function standIn(place: Place, at: Vec): Vec {
  const from = standFor(at, place.door.from, place.reach, place.near);
  if (!place.floor) return from;
  let floor = floors.get(place.floor);
  if (!floor) floors.set(place.floor, (floor = new Floor(place.floor)));
  const on = floor.nearest({ x: from[0], z: from[2] });
  return on ? [+on.x.toFixed(3), from[1], +on.z.toFixed(3)] : from;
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

/** The twelve spots of the sunny flat, in the order you walk them. */
const SPOT = new Map(NERVES.map(([spot, at]) => [spot, at]));

type Pinned = [spot: string, answer: string, fact: string, image: string];

// Standard school chemistry, written on 18 Dec 2026 and not checked against one text.
const ELEMENTS: Pinned[] = [
  ["the French press", "1 · Hydrogen", "H. The lightest element. About three quarters of the ordinary matter in the universe, by mass.", "Hydro means water. The water in the French press splits into bubbles so light they lift the plunger to the ceiling."],
  ["the brass lamp", "2 · Helium", "He. A noble gas, the second lightest. Breathe it and your voice squeaks.", "The brass lamp's shade is a helium balloon. It tugs at its cord and says hello in a squeaky voice."],
  ["the TV", "3 · Lithium", "Li. The lightest metal. Phone and laptop batteries run on it.", "The TV is lit by one huge lithium battery, and it is showing a phone at 1%."],
  ["the record player", "4 · Beryllium", "Be. A light, stiff metal. The James Webb Space Telescope's mirrors are made of it, coated in gold.", "A gold-plated berry spins on the record player, polished like a telescope mirror."],
  ["the bookshelf", "5 · Boron", "B. In borax, and in heat-proof borosilicate glass.", "The books on the shelf are so boring they have turned to glass. Heat-proof glass, made with boron."],
  ["the balcony doors", "6 · Carbon", "C. The basis of all known life. Diamond and pencil graphite are both pure carbon.", "The balcony glass has turned to diamond, and someone has scribbled all over it in pencil. Both are carbon."],
  ["the geraniums", "7 · Nitrogen", "N. About 78% of the air. Plants need it from the soil to grow.", "At night someone tips a bag of nitrogen fertiliser on the geraniums. By morning they reach the ceiling."],
  ["the folding chair", "8 · Oxygen", "O. About 21% of the air. We breathe it, and fire needs it.", "The folding chair on the balcony breathes in the fresh air, chest heaving, its mouth a big round O."],
  ["the monstera", "9 · Fluorine", "F. The most reactive element. The fluoride in toothpaste is made from it.", "The monstera brushes its teeth with fluoride toothpaste, foaming at every leaf."],
  ["the sofa", "10 · Neon", "Ne. A noble gas. It glows red-orange in signs.", "A red neon sign hangs over the sofa: OPEN. The cushions glow."],
  ["the floor lamp", "11 · Sodium", "Na. Half of table salt, with chlorine. Old streetlights glow orange with it.", "The floor lamp is an old orange streetlight. Instead of light, it pours salt on your head."],
  ["the rug", "12 · Magnesium", "Mg. Burns with a blinding white flame. It sits at the heart of chlorophyll.", "A strip of magnesium burns on the rug with a blinding white flare. You shield your eyes."],
];

// Clockwise from C, each key a fifth above the last. Sharps are things with points; flats are squashed.
const FIFTHS: Pinned[] = [
  ["the French press", "C", "C major. No sharps or flats. Relative minor: A minor.", "A cat sits in the French press, calm and plain. No sharp claws, nothing squashed."],
  ["the brass lamp", "G", "G major. 1 sharp: F♯. Relative minor: E minor.", "A giraffe bends down to read under the brass lamp. One sharp horn pokes the shade."],
  ["the TV", "D", "D major. 2 sharps: F♯ and C♯. Relative minor: B minor.", "A dog fills the TV screen, two sharp ears pricked up."],
  ["the record player", "A", "A major. 3 sharps: F♯, C♯ and G♯. Relative minor: F♯ minor.", "An alligator rides round on the record player, three sharp teeth showing."],
  ["the bookshelf", "E", "E major. 4 sharps: F♯, C♯, G♯ and D♯. Relative minor: C♯ minor.", "An elephant has climbed onto the bookshelf. Four sharp pencils stick out of its trunk."],
  ["the balcony doors", "B", "B major. 5 sharps: F♯, C♯, G♯, D♯ and A♯. Relative minor: G♯ minor.", "Bees pour in through the balcony doors, each with five sharp stings."],
  ["the geraniums", "F♯ or G♭", "Halfway round: 6 sharps as F♯ major, or 6 flats as G♭ major. Relative minor: D♯ or E♭ minor.", "In the geranium pot a fish with six sharp fins swims under a goose squashed flat."],
  ["the folding chair", "D♭", "D♭ major. 5 flats: B♭, E♭, A♭, D♭ and G♭. Relative minor: B♭ minor.", "A duck sits on the folding chair. It has squashed five pancakes flat."],
  ["the monstera", "A♭", "A♭ major. 4 flats: B♭, E♭, A♭ and D♭. Relative minor: F minor.", "An anchor hangs from the monstera, pressing four leaves flat."],
  ["the sofa", "E♭", "E♭ major. 3 flats: B♭, E♭ and A♭. Relative minor: C minor.", "An eel lies along the sofa, flattening three cushions."],
  ["the floor lamp", "B♭", "B♭ major. 2 flats: B♭ and E♭. Relative minor: G minor.", "A bat hangs from the floor lamp, both wings pressed flat."],
  ["the rug", "F", "F major. 1 flat: B♭. Relative minor: D minor.", "A frog lies on the rug, flat as the rug. One more fifth and you are back at the cat."],
];

// Cairo usage, written in Latin letters the way Egyptians text them.
const CAIRO: Pinned[] = [
  ["the French press", "Sabah el kheir", "صباح الخير · Good morning. The answer is sabah el noor, morning of light.", "Steam from the French press writes sabah el kheir in the morning sun. The sun writes back: sabah el noor."],
  ["the brass lamp", "Ezzayak?", "إزيك · How are you? Ezzayak to a man, ezzayek to a woman.", "An easy yak lies warm under the brass lamp. It looks up and asks how you are: ezzayak?"],
  ["the TV", "El hamdulillah", "الحمد لله · Thank God. The usual answer to how are you, good day or bad.", "On the TV a whole football stadium answers at once, hands to the sky: el hamdulillah."],
  ["the record player", "Law samaht", "لو سمحت · Please, or excuse me. Law samahti to a woman.", "Before the needle drops it asks the record, as politely as a waiter: law samaht?"],
  ["the bookshelf", "Shukran", "شكراً · Thank you. The answer is afwan.", "Every book on the shelf is a sugar cube. Sugar-Ann hands you one, and you say shukran."],
  ["the balcony doors", "Fein?", "فين · Where? Fein el metro? Where is the metro?", "You lean off the balcony looking for a fine view of the street. Where is it? Fein?"],
  ["the geraniums", "Bekam?", "بكام · How much? Point at it and ask.", "Every geranium wears a price tag. A camel leans in from the street and asks: be-kam?"],
  ["the folding chair", "Ghali awi", "غالي أوي · Too expensive. Say it, then start to walk away.", "The folding chair costs a fortune. Ghali awi, you say, fold it up and walk off. The seller calls you back."],
  ["the monstera", "Mafeesh moshkela", "مفيش مشكلة · No problem.", "The monstera's leaves are full of holes. Mafeesh moshkela, it says. They are meant to be."],
  ["the sofa", "Yalla", "يلا · Come on, let's go.", "The sofa bucks like a horse and throws you off. Yalla, yalla! Up and out."],
  ["the floor lamp", "Inshallah", "إن شاء الله · God willing. Also a polite maybe.", "You ask the floor lamp to switch on. It says inshallah, and stays dark."],
  ["the rug", "Ma'a el salama", "مع السلامة · Goodbye. Word for word, go with safety.", "The rug rolls itself up into a flying carpet and waves from the balcony: ma'a el salama."],
];

// In order of birth. Dates and works as given in standard histories; written on 18 Dec 2026.
const THINKERS: Pinned[] = [
  ["the French press", "al-Khwarizmi", "c. 780, Khwarazm. His book on al-jabr gave algebra its name, and 'algorithm' comes from his.", "The French press is solving for x. Grounds on one side, water on the other, it balances the two: al-jabr."],
  ["the brass lamp", "al-Kindi", "c. 801, Kufa. Called the philosopher of the Arabs. Wrote the oldest known account of breaking codes by counting letters.", "Al-Kindi kindles the brass lamp. It flashes a coded message, and he cracks it by counting which flash comes most."],
  ["the TV", "al-Razi", "c. 865, Rayy. Physician. His treatise is the oldest known to tell smallpox from measles.", "On the TV, al-Razi studies two rashes side by side and tells measles from smallpox."],
  ["the record player", "al-Farabi", "c. 872. Called the Second Teacher, after Aristotle. Wrote the Great Book of Music.", "Al-Farabi's Great Book of Music is playing on the record player. The sleeve calls him the Second Teacher."],
  ["the bookshelf", "Ibn al-Haytham", "c. 965, Basra. His Book of Optics showed that we see by light coming into the eye, and tested it by experiment.", "The bookshelf is dark inside. Light through a pinhole throws the balcony upside down across the books."],
  ["the balcony doors", "al-Biruni", "973, Khwarazm. Worked out the Earth's radius from a mountain top. Wrote a great study of India.", "Al-Biruni stands at the balcony, measures how far the horizon dips, and works out the size of the Earth."],
  ["the geraniums", "Ibn Sina", "980, near Bukhara. Avicenna in Latin. His Canon of Medicine was taught in Europe's medical schools for centuries.", "Ibn Sina takes each geranium's pulse and writes it a prescription from his Canon of Medicine."],
  ["the folding chair", "al-Ghazali", "1058, Tus. Attacked the philosophers in The Incoherence of the Philosophers, then left his post in Baghdad to live as a Sufi.", "Al-Ghazali folds up his chair, says the philosophers make no sense, and walks out of Baghdad."],
  ["the monstera", "Ibn Rushd", "1126, Córdoba. Averroes in Latin, the Commentator on Aristotle. Answered al-Ghazali in The Incoherence of the Incoherence.", "Ibn Rushd rushes in and points at the monstera's holes. Al-Ghazali's argument is as full of them, he says."],
  ["the sofa", "Ibn Arabi", "1165, Murcia. Sufi thinker called the Greatest Master. His followers named his view the unity of being.", "Ibn Arabi lies dreaming on the sofa, and the whole room melts into one being."],
  ["the floor lamp", "al-Tusi", "Nasir al-Din, 1201, Tus. Built the observatory at Maragha. The Tusi couple makes a straight line from two turning circles.", "Two circles roll one inside the other in the floor lamp's shade, and the bulb slides up and down in a straight line."],
  ["the rug", "Ibn Khaldun", "1332, Tunis. His Muqaddimah explains how dynasties rise on group feeling, 'asabiyya, and fall within about three generations.", "The rug tells a story. Tribes march in hard from the fringe, take the middle, grow soft, and fray in three generations."],
];

export interface Starter {
  name: string;
  /** One line on what it is, for the list of examples. */
  about: string;
  rows: Pinned[];
}

export const STARTERS: Starter[] = [
  { name: "The twelve cranial nerves", about: "Anatomy. From smell to the tongue, in order.", rows: NERVES.map(([spot, , answer, fact, image]) => [spot, answer, fact, image]) },
  { name: "The first twelve elements", about: "Chemistry. Hydrogen to magnesium, in order.", rows: ELEMENTS },
  { name: "The circle of fifths", about: "Music. The twelve keys, each a fifth above the last.", rows: FIFTHS },
  { name: "Egyptian Arabic for a first week in Cairo", about: "Language. Twelve phrases to get by.", rows: CAIRO },
  { name: "Twelve Muslim thinkers, al-Khwarizmi to Ibn Khaldun", about: "History. In order of birth, 780 to 1332.", rows: THINKERS },
  ...LANGUAGES.map((lesson): Starter => ({
    name: lesson.name, about: "Language. Eight phrases to start speaking.",
    rows: lesson.rows.map(([answer, fact, image], i): Pinned => [NERVES[i][0], answer, fact, image]),
  })),
];

export function starter(which: Starter, now = Date.now()): Palace {
  const place = SAMPLE;
  return {
    id: makeId(),
    name: which.name,
    place: place.id,
    by: null,
    createdAt: now,
    updatedAt: now,
    memories: which.rows.map(([spot, answer, fact, image]) => {
      const at = SPOT.get(spot)!;
      return { id: makeId(), spot, at, answer, fact, image, from: standIn(place, at), review: newReview() };
    }),
  };
}

export const cranialNerves = (now = Date.now()) => starter(STARTERS[0], now);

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
        ? { ...memory, ...again, from: standIn(place, again.at) }
        : { ...memory, spot: "", at: null, from: null };
    }),
  };
}

/**
 * Stands the example's stops in the sunny flat where the room now puts them. Palaces saved before
 * the full build of 19 Dec kept the draft's spots, short of the door; those saved before walking
 * came in could stand off the walkable floor. Spots you placed yourself,
 * and other rooms, are left alone. Returns the same palace when nothing moves.
 */
export function restand(palace: Palace, now = Date.now()): Palace {
  if (palace.place !== SAMPLE.id) return palace;
  const known = new Set([...SPOT.values()].map((at) => at.join(",")));
  let moved = false;
  const memories = palace.memories.map((memory) => {
    if (!memory.at || !memory.from || !known.has(memory.at.join(","))) return memory;
    const from = standIn(SAMPLE, memory.at);
    if (from.every((v, i) => Math.abs(v - memory.from![i]) < 1e-6)) return memory;
    moved = true;
    return { ...memory, from };
  });
  // A newer date, so the moved palace is the one kept and sent to the account.
  return moved ? { ...palace, memories, updatedAt: now } : palace;
}
