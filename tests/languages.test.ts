import { describe, it, expect } from "vitest";
import { LANGUAGES, checkPhrase, lessonFor } from "../client/src/loci/languages";
import { STARTERS, starter } from "../client/src/loci/starters";
import { schedule } from "../client/src/loci/model";

describe("language lessons", () => {
  it("provides six separate eight-phrase palaces with persistent review state", () => {
    expect(LANGUAGES).toHaveLength(6);
    for (const l of LANGUAGES) {
      const palace = starter(STARTERS.find(s => s.name === l.name)!);
      expect(lessonFor(palace.name)?.locale).toBe(l.locale);
      expect(palace.memories).toHaveLength(8);
      for (const m of palace.memories) {
        expect(checkPhrase(m.answer, m.answer, l.locale)).toBe(true);
        expect(schedule(m.review, "good", null, 0).due).toBe(2 * 86_400_000);
      }
    }
  });
  it("does not mark omitted words, accents or characters as correct", () => {
    expect(checkPhrase("cómo", "¿Cómo estás?", "es-MX")).toBe(false);
    expect(checkPhrase("a bientôt", "À bientôt", "fr-FR")).toBe(false);
    expect(checkPhrase("你好吗", "你好吗？", "zh-CN")).toBe(true);
    expect(checkPhrase("你好吗吗", "你好吗？", "zh-CN")).toBe(false);
    expect(checkPhrase("Я понимаю", "Я не понимаю", "ru-RU")).toBe(false);
  });
  it("allows punctuation and common Persian keyboard variants", () => {
    expect(checkPhrase(" buenos días  ", "Buenos días", "es-MX")).toBe(true);
    expect(checkPhrase("متوجه نمي شم", "متوجه نمی‌شم", "fa-IR")).toBe(true);
    expect(checkPhrase("", "Bonjour", "fr-FR")).toBeNull();
  });
});
