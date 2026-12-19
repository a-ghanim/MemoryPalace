import { describe, expect, it } from "vitest";
import { check, newReview, schedule, splitPlainly } from "../client/src/loci/model";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 18);

describe("check", () => {
  it("returns null when nothing was typed", () => {
    expect(check("", "Oculomotor")).toBeNull();
    expect(check("  ", "Oculomotor")).toBeNull();
  });

  it("skips roman numerals in the answer", () => {
    expect(check("oculomotor", "III · Oculomotor")).toBe(true);
    expect(check("Oculomotor", "III. Oculomotor")).toBe(true);
    expect(check("trochlear", "III · Oculomotor")).toBe(false);
  });

  it("ignores case, accents and punctuation", () => {
    expect(check("ibn khaldun", "Ibn Khaldun")).toBe(true);
    expect(check("al-Khwarizmi", "al-Khwārizmī")).toBe(true);
  });

  it("allows a slip in a long word", () => {
    expect(check("oculomotr", "Oculomotor")).toBe(true);
    expect(check("oculomoter", "Oculomotor")).toBe(true);
    expect(check("oculmtr", "Oculomotor")).toBe(false);
  });

  it("allows only one slip in a medium word and none in a short one", () => {
    expect(check("hydrogn", "Hydrogen")).toBe(true);
    expect(check("helum", "Helium")).toBe(true);
    expect(check("lithum", "Lithium")).toBe(true);
    expect(check("neon", "Neo")).toBe(false);
  });

  it("needs numbers to match exactly", () => {
    expect(check("1332", "1332")).toBe(true);
    expect(check("1333", "1332")).toBe(false);
    expect(check("13 32", "1332")).toBe(true);
    expect(check("1 3 3", "1332")).toBe(false);
  });

  it("is partial when only some key words are there", () => {
    expect(check("ibn", "Ibn Khaldun")).toBeNull();
    expect(check("khaldun", "Ibn Khaldun")).toBeNull();
    expect(check("somebody else", "Ibn Khaldun")).toBe(false);
  });

  it("keeps an answer that is only a letter that could be a numeral, like the key of C", () => {
    expect(check("C", "C")).toBe(true);
    expect(check("c", "C")).toBe(true);
    expect(check("g", "C")).toBe(false);
  });
});

describe("check, in Arabic", () => {
  it("takes the phrase written apart or run together", () => {
    expect(check("الحمد لله", "الحمد لله")).toBe(true);
    expect(check("الحمدلله", "الحمد لله")).toBe(true);
    expect(check("انشاء الله", "إن شاء الله")).toBe(true);
    expect(check("إنشاء الله", "إن شاء الله")).toBe(true);
  });

  it("ignores hamza, vowel marks and the two ways of writing a final letter", () => {
    expect(check("شكرا", "شكراً")).toBe(true);
    expect(check("ازيك", "إزيك")).toBe(true);
    expect(check("مع السلامه", "مع السلامة")).toBe(true);
    expect(check("غالي اوي", "غالي أوي")).toBe(true);
  });

  it("still tells one phrase from another", () => {
    expect(check("مع السلامة", "صباح الخير")).toBe(false);
    expect(check("الله", "إن شاء الله")).toBeNull();
    expect(check("ميلاد", "يلا")).toBe(false);
  });
});

describe("schedule", () => {
  const fresh = newReview();

  it("brings a miss back at once and resets the streak", () => {
    const next = schedule({ ...fresh, interval: 6, streak: 3 }, "again", null, NOW);
    expect(next).toMatchObject({ due: NOW, interval: 0, streak: 0, last: NOW });
  });

  it("sets the first gap by how well it went", () => {
    expect(schedule(fresh, "hard", null, NOW).interval).toBe(1);
    expect(schedule(fresh, "good", null, NOW).interval).toBe(2);
    expect(schedule(fresh, "easy", null, NOW).interval).toBe(4);
  });

  it("makes the next gap longer each time", () => {
    const first = schedule(fresh, "good", null, NOW);
    const second = schedule(first, "good", null, NOW + 2 * DAY);
    expect(second.interval).toBeGreaterThan(first.interval);
    expect(second.streak).toBe(2);
    expect(second.due).toBe(NOW + 2 * DAY + second.interval * DAY);
  });

  it("moves ease down for hard, up for easy, never below 1.3", () => {
    expect(schedule(fresh, "hard", null, NOW).ease).toBeCloseTo(2.35);
    expect(schedule(fresh, "easy", null, NOW).ease).toBeCloseTo(2.65);
    expect(schedule({ ...fresh, ease: 1.3 }, "hard", null, NOW).ease).toBe(1.3);
  });

  it("keeps the gap short of an exam date", () => {
    const long = { ...fresh, streak: 4, interval: 30 };
    const by = NOW + 10 * DAY;
    const next = schedule(long, "good", by, NOW);
    expect(next.interval).toBe(5);
    expect(next.due).toBeLessThan(by);
  });

  it("always leaves a gap of at least a day, even on exam day", () => {
    expect(schedule({ ...fresh, streak: 2, interval: 5 }, "good", NOW + DAY / 2, NOW).interval).toBe(1);
  });

  it("ignores an exam date in the past", () => {
    expect(schedule(fresh, "easy", NOW - DAY, NOW).interval).toBe(4);
  });
});

describe("splitPlainly", () => {
  it("makes one memory a line and drops bullets and numbers", () => {
    const out = splitPlainly("- Alpha\n2. Beta\n* Gamma\n\n");
    expect(out.map((m) => m.answer)).toEqual(["Alpha", "Beta", "Gamma"]);
  });

  it("keeps 'term: meaning' as a pair", () => {
    expect(splitPlainly("Mitochondria: the powerhouse of the cell\nRibosome = makes protein")).toEqual([
      { answer: "Mitochondria", fact: "the powerhouse of the cell" },
      { answer: "Ribosome", fact: "makes protein" },
    ]);
  });

  it("splits one paragraph into sentences", () => {
    const out = splitPlainly("Water boils at 100 degrees. Ice melts at zero! Is steam a gas?");
    expect(out).toHaveLength(3);
  });

  it("keeps a long line whole as the fact and cuts the answer", () => {
    const line = "word ".repeat(40).trim();
    const [one] = splitPlainly(`${line}\nshort`);
    expect(one.answer).toHaveLength(120);
    expect(one.fact).toBe(line);
  });

  it("takes at most forty", () => {
    const text = Array.from({ length: 60 }, (_, i) => `item ${i}`).join("\n");
    expect(splitPlainly(text)).toHaveLength(40);
  });

  it("returns nothing for empty text", () => {
    expect(splitPlainly("  \n ")).toEqual([]);
  });
});
