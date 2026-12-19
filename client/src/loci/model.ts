/** A palace: what you are learning, pinned to spots in one place, in the order you walk them. */
export type Vec = [number, number, number];

export interface Review {
  /** When it is next due, in ms. 0 means it has never been recalled. */
  due: number;
  /** Days until the next review after a good recall. */
  interval: number;
  ease: number;
  streak: number;
  last: number | null;
}

export interface Memory {
  id: string;
  /** What you should be able to say at this spot: a name, a term, a number. */
  answer: string;
  /** What it means, or the rest of what to remember. */
  fact: string;
  /** The picture that ties it to the spot. */
  image: string;
  /** Where it is in the room, as you would say it. Empty until placed. */
  spot: string;
  /** Where the pin sits and where you stand to see it. Null until placed. */
  at: Vec | null;
  from: Vec | null;
  review: Review;
}

export interface Palace {
  id: string;
  name: string;
  place: string;
  memories: Memory[];
  /** Optional: the day you need it by, so reviews are planned before it. */
  by: number | null;
  createdAt: number;
  updatedAt: number;
}

export const newReview = (): Review => ({ due: 0, interval: 0, ease: 2.5, streak: 0, last: null });
export const makeId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

const DAY = 24 * 60 * 60 * 1000;
const FIRST = { hard: 1, good: 2, easy: 4 } as const;
export type Mark = "again" | "hard" | "good" | "easy";

/**
 * Spaced review: a miss comes back in the same session, a recall comes back later each time.
 * With an exam date, no gap runs past it, so the last review lands before the day.
 */
export function schedule(review: Review, mark: Mark, by: number | null, now = Date.now()): Review {
  if (mark === "again") return { ...review, due: now, interval: 0, streak: 0, last: now };
  const ease = Math.max(1.3, review.ease + { hard: -0.15, good: 0, easy: 0.15 }[mark]);
  const grow = { hard: 1.2, good: ease, easy: ease * 1.3 }[mark];
  let interval = review.streak === 0 ? FIRST[mark] : Math.max(review.interval + 1, Math.round(review.interval * grow));
  if (by && by > now) {
    const left = Math.floor((by - now) / DAY);
    // Keep at least one more look before the day, halfway there.
    interval = Math.max(1, Math.min(interval, Math.ceil(left / 2)));
  }
  return { due: now + interval * DAY, interval, ease, streak: review.streak + 1, last: now };
}

export const isDue = (memory: Memory, now = Date.now()) => memory.review.due <= now;
export const placed = (palace: Palace) => palace.memories.filter((memory) => memory.at && memory.from);

/**
 * Letters and digits only, lower case, so "III · Oculomotor" and "oculomotor" can be compared.
 * Arabic letters that are often written one for the other are folded together (ة and ه, ى and ي),
 * and hamza and vowel marks are dropped, so شكراً and شكرا match.
 */
const plain = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/\u0640/g, "")
    .replace(/\u0629/g, "\u0647")
    .replace(/\u0649/g, "\u064A")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const ARABIC = /[\u0600-\u06FF]/;

function distance(a: string, b: string) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let corner = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const above = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, corner + (a[i - 1] === b[j - 1] ? 0 : 1));
      corner = above;
    }
  }
  return row[b.length];
}

const ROMAN = /^(?=[ivxlc]+$)c{0,3}(xc|xl|l?x{0,3})(ix|iv|v?i{0,3})$/;

/**
 * Whether what was typed has the answer in it. Roman numerals and filler are not needed: for
 * "III · Oculomotor", "oculomotor" counts. A slip of a letter or two in a long word counts.
 * Numbers must match exactly. Returns null when it can't tell, so you mark it yourself.
 */
export function check(typed: string, answer: string): boolean | null {
  const said = plain(typed);
  if (!said) return null;
  const all = plain(answer).split(" ").filter(Boolean);
  // An answer that is only a numeral, like the key of "C", is kept: there is nothing else to match.
  const words = all.filter((word) => !ROMAN.test(word));
  if (!words.length) words.push(...all);
  if (!words.length) return null;
  if (words.every((word) => /^\d+$/.test(word))) return said.replace(/\D/g, "") === words.join("");
  // Arabic phrases are written run together as often as apart (الحمدلله, انشاء الله), so for them
  // the whole phrase counts wherever it is said, spaces or not. Not a short one: يلا is inside ميلاد.
  const joined = words.join("");
  if (ARABIC.test(answer) && joined.length >= 4 && said.replace(/ /g, "").includes(joined)) return true;
  const heard = said.split(" ");
  const key = words.filter((word) => word.length > 2);
  const found = (word: string) =>
    heard.some((h) => h === word || (word.length >= 5 && h.length >= 4 && distance(h, word) <= (word.length >= 8 ? 2 : 1)));
  const hits = (key.length ? key : words).filter(found).length;
  return hits === (key.length ? key : words).length ? true : hits === 0 ? false : null;
}

/** Splits text into memories without AI: one per line, "term: meaning" kept as a pair. */
export function splitPlainly(text: string): Pick<Memory, "answer" | "fact">[] {
  const lines = text.split(/\r?\n/).map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim()).filter(Boolean);
  const source = lines.length > 1 ? lines : text.split(/(?<=[.!?])\s+/).map((part) => part.trim()).filter(Boolean);
  return source.slice(0, 40).map((line) => {
    const pair = line.match(/^(.{1,80}?)\s*(?::|—|–| - |=)\s*(.+)$/);
    return pair ? { answer: pair[1].trim(), fact: pair[2].trim() } : { answer: line.slice(0, 120), fact: line.length > 120 ? line : "" };
  });
}
