/**
 * Ready-made palaces. They open without the server or an AI model. Each list has eight
 * memories, in the order of LANDMARKS: pedestal, treasure chest, statue, bookstand, throne,
 * vase, mirror, globe. Every trick happens on the object its memory stands on.
 */
export interface Chunk {
  title: string;
  content: string;
  mnemonic?: string;
  keywords?: string[];
  category?: string;
}

export interface Sample {
  name: string;
  icon: string;
  roomNames: string[];
  chunks: Chunk[];
}

type Row = [title: string, content: string, mnemonic: string, keywords: string[]];

const sample = (name: string, icon: string, category: string, roomNames: string[], rows: Row[]): Sample => ({
  name,
  icon,
  roomNames,
  chunks: rows.map(([title, content, mnemonic, keywords]) => ({ title, content, mnemonic, keywords, category })),
});

export const SAMPLES: Sample[] = [
  sample("Solar System", "🪐", "planet", ["Rocky Hall", "Giants' Gallery", "Frozen Wing"], [
    [
      "Mercury, the small fast one",
      "Mercury is the smallest planet and the closest to the Sun. It completes an orbit in just 88 Earth days.",
      "A tiny runner in winged sandals sprints laps around the pedestal. The number on his vest is 88, and his back is sunburnt.",
      ["smallest", "88 days"],
    ],
    [
      "Venus, the hottest",
      "Venus is the hottest planet, with a surface near 465°C. It is close to Earth in size and is often called Earth's twin.",
      "Lift the lid of the treasure chest and heat blasts out like an oven. Inside, Earth's twin is baking at 465 degrees.",
      ["465°C", "Earth's twin"],
    ],
    [
      "Earth, the wet one",
      "Earth is the only planet known to have liquid water on its surface, and the only one known to support life.",
      "The statue is crying real water. Where the tears land, moss, frogs and small children spring up.",
      ["liquid water", "life"],
    ],
    [
      "Mars and its giant volcano",
      "Mars is called the Red Planet because of the iron oxide in its soil. It has the largest known volcano, Olympus Mons.",
      "The book on the bookstand is made of rusty iron. Open it and a volcano pops up, far too tall for the page.",
      ["iron oxide", "Olympus Mons"],
    ],
    [
      "Jupiter, the king",
      "Jupiter is the largest planet. Its Great Red Spot is a storm wider than Earth that has been watched continuously since the 1800s.",
      "The fattest king you have ever seen is wedged into the throne. On his belly is a red spot that never stops swirling.",
      ["largest", "Great Red Spot"],
    ],
    [
      "Saturn and its rings",
      "Saturn is known for its bright rings, which are made mostly of ice with some rock and dust.",
      "Someone is playing ring toss with the vase. The rings are ice, and they chime as they land around its neck.",
      ["rings", "ice"],
    ],
    [
      "Uranus, on its side",
      "Uranus is tipped about 98 degrees, so it spins on its side. Methane in its atmosphere makes it look blue-green.",
      "In the mirror you are lying on your side and your face has turned blue-green.",
      ["98° tilt", "methane"],
    ],
    [
      "Neptune, the windiest",
      "Neptune is the windiest planet, with winds of more than 2,000 km/h. It is the farthest planet from the Sun.",
      "The globe spins so fast that the wind coming off it takes your hat, and the hat lands at the very end of the hall.",
      ["2,000 km/h", "farthest"],
    ],
  ]),
  sample("Greek Mythology", "⚡", "god", ["Olympus Hall", "Temple Court", "Moonlit Room"], [
    [
      "Zeus, king of the gods",
      "Zeus is the king of the gods and the ruler of Mount Olympus. His weapon is the thunderbolt.",
      "The pedestal is a tiny mountain. Lightning strikes the top every time you look away.",
      ["Olympus", "thunderbolt"],
    ],
    [
      "Poseidon, god of the sea",
      "Poseidon is the god of the sea, earthquakes and horses. He carries a trident.",
      "The treasure chest shakes, then bursts open. Seawater pours out, and a horse rides the wave with a giant fork in its teeth.",
      ["sea", "trident", "horses"],
    ],
    [
      "Hades, ruler of the dead",
      "Hades rules the underworld, the home of the dead. Its gate is guarded by the three-headed dog Cerberus.",
      "The statue points down at a trapdoor. Three dog heads push out of it, all wanting the same biscuit.",
      ["underworld", "Cerberus"],
    ],
    [
      "Athena, goddess of wisdom",
      "Athena is the goddess of wisdom and of strategy in war. She was born fully armoured from the head of Zeus.",
      "The book on the bookstand has a headache. It splits open and a woman in full armour steps out, already correcting the text.",
      ["wisdom", "born from Zeus's head"],
    ],
    [
      "Apollo, god of music",
      "Apollo is the god of music, poetry, prophecy and healing, and is linked with the Sun.",
      "A glowing young man lounges on the throne, playing the lyre and singing tomorrow's news.",
      ["music", "prophecy"],
    ],
    [
      "Artemis, goddess of the hunt",
      "Artemis is the goddess of the hunt and of wild animals, and is linked with the Moon. She is Apollo's twin sister.",
      "Arrows stick out of the vase like flowers. A deer drinks from it by moonlight.",
      ["hunt", "Moon", "Apollo's twin"],
    ],
    [
      "Aphrodite, goddess of love",
      "Aphrodite is the goddess of love and beauty. In one story she was born from sea foam near Cyprus.",
      "The mirror foams like a bubble bath. Someone beautiful steps out of it and winks at you.",
      ["love", "sea foam"],
    ],
    [
      "Hermes, the messenger",
      "Hermes is the messenger of the gods. He wears winged sandals and protects travellers and thieves.",
      "The globe has grown little wings on its stand. It is flying off with your wallet and a letter addressed to you.",
      ["messenger", "winged sandals"],
    ],
  ]),
  sample("Famous Artists", "🎨", "artist", ["Renaissance Room", "Colour Studio", "Dream Gallery"], [
    [
      "Leonardo da Vinci",
      "Leonardo da Vinci painted the Mona Lisa and The Last Supper. He also sketched flying machines centuries before anyone flew.",
      "A lady with a faint smile sits on the pedestal. She pulls a cord and takes off in a wooden helicopter.",
      ["Mona Lisa", "flying machines"],
    ],
    [
      "Michelangelo",
      "Michelangelo carved David and painted the Sistine Chapel ceiling between 1508 and 1512. He worked standing up, with his head bent back.",
      "Inside the lid of the treasure chest is a whole painted ceiling. A little man stands in the chest with a stiff neck, dripping paint in his eyes.",
      ["David", "Sistine Chapel"],
    ],
    [
      "Vincent van Gogh",
      "Vincent van Gogh painted The Starry Night in 1889, while he was staying in an asylum at Saint-Rémy in France.",
      "The statue has a bandage over one ear. Yellow stars swirl around its head like bees.",
      ["Starry Night", "Saint-Rémy"],
    ],
    [
      "Pablo Picasso",
      "Pablo Picasso founded Cubism together with Georges Braque. In 1937 he painted Guernica, about the bombing of a Basque town.",
      "The book on the bookstand has been chopped into cubes. Both eyes of the face on the cover are on the same side.",
      ["Cubism", "Guernica"],
    ],
    [
      "Claude Monet",
      "Claude Monet was a founder of Impressionism. He painted the water lilies in his garden about 250 times.",
      "The throne floats on a pond. You try to sit down and land on a lily pad, one of 250, all slightly blurry.",
      ["Impressionism", "water lilies"],
    ],
    [
      "Frida Kahlo",
      "Frida Kahlo painted self-portraits about identity, pain and Mexican culture.",
      "The vase wears a crown of flowers and one long eyebrow. It is painting a picture of itself.",
      ["self-portraits", "Mexico"],
    ],
    [
      "Salvador Dalí",
      "Salvador Dalí was a Surrealist. He painted the melting clocks of The Persistence of Memory in 1931.",
      "The mirror is melting off its stand like cheese. A clock slides down the glass, still ticking.",
      ["Surrealism", "melting clocks"],
    ],
    [
      "Andy Warhol",
      "Andy Warhol was a leader of Pop Art. In 1962 he showed his Campbell's Soup Cans and made his Marilyn Monroe prints.",
      "The globe is a giant soup can, spinning. Every country on the label is the same face in a different colour.",
      ["Pop Art", "soup cans"],
    ],
  ]),
  sample("World Wonders", "🏛️", "place", ["Hall of Stone", "Hall of Emperors", "Hall of the Sun"], [
    [
      "Great Wall of China",
      "The Great Wall of China is a network of walls built over many centuries. All of its sections together measure about 21,000 km.",
      "A wall no taller than your thumb winds round and round the pedestal. You follow it with your finger and never reach the end.",
      ["21,000 km", "centuries"],
    ],
    [
      "Machu Picchu",
      "Machu Picchu is a 15th-century Inca citadel in Peru, about 2,430 metres up in the Andes.",
      "Open the treasure chest and clouds roll out. Below them a llama guards a stone city that should not fit inside.",
      ["Inca", "Andes"],
    ],
    [
      "The Colosseum",
      "The Colosseum in Rome could hold about 50,000 people. They came to watch gladiators and public spectacles.",
      "The statue puts on a gladiator's helmet. Fifty thousand ants in togas cheer from the floor.",
      ["Rome", "50,000"],
    ],
    [
      "Petra",
      "Petra in Jordan has tombs and temples cut straight into rose-red cliffs by the Nabataeans.",
      "The book on the bookstand is a slab of pink rock. Someone has carved a front door into the page, and a camel is knocking.",
      ["Jordan", "Nabataeans"],
    ],
    [
      "The Taj Mahal",
      "The Taj Mahal in Agra was built by the Mughal emperor Shah Jahan as a tomb for his wife Mumtaz Mahal.",
      "An emperor refuses to sit on the white marble throne. He keeps it empty, with a single rose on it, for his wife.",
      ["Shah Jahan", "Mumtaz Mahal"],
    ],
    [
      "Christ the Redeemer",
      "Christ the Redeemer stands on Corcovado mountain above Rio de Janeiro. The statue is 30 metres tall without its base.",
      "The vase has grown two long arms and holds them out for a hug. Samba music comes from inside.",
      ["Rio de Janeiro", "30 m"],
    ],
    [
      "Chichén Itzá",
      "The main pyramid at Chichén Itzá in Mexico has 365 steps, one for each day of the year. Near the equinoxes a shadow like a snake moves down its side.",
      "A snake of shadow slides down the mirror, tearing off one calendar page at every step.",
      ["365 steps", "snake shadow"],
    ],
    [
      "The Great Pyramid of Giza",
      "The Great Pyramid of Giza was the tallest structure made by people for about 3,800 years.",
      "The point of a pyramid pokes out through the top of the globe. Every other building on Earth is looking up at it, jealous.",
      ["Egypt", "3,800 years"],
    ],
  ]),
  sample("Human Body", "🫀", "organ", ["Pulse Room", "Breathing Room", "Outer Gallery"], [
    [
      "The heart",
      "The heart beats about 100,000 times a day and moves roughly 7,500 litres of blood.",
      "The top of the pedestal thumps like a drum, 100,000 times a day. The neighbours have complained.",
      ["100,000 beats", "blood"],
    ],
    [
      "The brain",
      "The brain has about 86 billion neurons. It is around 2 percent of the body's weight and uses about 20 percent of its energy.",
      "In the treasure chest sits a small brain plugged into every socket in the house. It eats a fifth of the electricity.",
      ["86 billion neurons", "20% of energy"],
    ],
    [
      "The skeleton",
      "An adult skeleton has 206 bones. The body keeps replacing old bone, and renews most of the skeleton in about ten years.",
      "The statue is swapping its own bones for new ones. The old ones lie in a pile with a sign saying 206.",
      ["206 bones", "ten years"],
    ],
    [
      "The lungs",
      "The lungs hold hundreds of millions of tiny air sacs called alveoli, where oxygen passes into the blood.",
      "The book on the bookstand breathes in and out. Its pages are bubble wrap, with millions of tiny bubbles.",
      ["alveoli", "oxygen"],
    ],
    [
      "The liver",
      "The liver does hundreds of jobs, including cleaning the blood and making bile. It can grow back after part of it is removed.",
      "A very busy clerk sits on the throne stamping hundreds of forms. Someone takes a piece of her, and it grows back.",
      ["bile", "grows back"],
    ],
    [
      "The small intestine",
      "The small intestine is about 6 metres long. Finger-like folds called villi help it absorb food.",
      "Pull on the thread hanging from the vase and out comes six metres of pink hose, lined with tiny waving fingers.",
      ["6 metres", "villi"],
    ],
    [
      "The skin",
      "The skin is the body's largest organ. Its outer layer replaces itself about once a month.",
      "Your reflection in the mirror unzips its skin, hangs it up and puts on a fresh one. It does this every month.",
      ["largest organ", "monthly"],
    ],
    [
      "The eyes",
      "Each eye has about 6 million cone cells, which see colour, and about 120 million rod cells, which work in dim light.",
      "The globe is a giant eyeball. It turns to look at you, and ice cream cones of every colour fall from its lashes.",
      ["cones", "rods"],
    ],
  ]),
  sample("Programming", "💻", "concept", ["Storage Room", "Workshop", "Hall of Mirrors"], [
    [
      "Variables",
      "A variable is a named place that stores a value. The value can change while the name stays the same.",
      "A box on the pedestal is labelled AGE. Every year someone swaps the number inside and leaves the label alone.",
      ["name", "value"],
    ],
    [
      "Arrays",
      "An array stores many values in order under one name. You reach each value by its index, and the index starts at zero.",
      "The treasure chest has numbered drawers. The first one is marked 0, and the pirate who started at 1 missed the gold.",
      ["index", "starts at zero"],
    ],
    [
      "Functions",
      "A function is a reusable block of code with a name. It runs when you call it.",
      "The statue stands frozen until you call its name. Then it does its one trick, and freezes again.",
      ["reusable", "call"],
    ],
    [
      "Conditionals",
      "A conditional, such as if and else, runs different code depending on whether something is true.",
      "The book on the bookstand asks, is it raining? Say yes and it hands you an umbrella. Say no and you get sunglasses.",
      ["if", "else"],
    ],
    [
      "Loops",
      "A loop repeats code. A for loop usually counts its turns. A while loop keeps going as long as a condition is true.",
      "A prince walks around the throne again and again. He may only sit down when the counter says ten.",
      ["for", "while"],
    ],
    [
      "Objects",
      "An object groups related data and functions together as keys and values.",
      "Every flower in the vase has a tag. Colour: red. Smell: sweet. One is tagged water(), and when you read it the flower waters itself.",
      ["keys", "values"],
    ],
    [
      "Recursion",
      "Recursion is when a function calls itself on a smaller piece of the problem, until it reaches a case simple enough to stop.",
      "In the mirror you are holding a mirror, and in that one you hold a smaller one. The last one is a dot, and the dot says stop.",
      ["calls itself", "stopping case"],
    ],
    [
      "APIs",
      "An API is an agreed way for one program to ask another for something, without knowing how it works inside.",
      "The globe is a restaurant with a waiter in every country. You order from the menu, and nobody lets you into the kitchen.",
      ["request", "interface"],
    ],
  ]),
];
