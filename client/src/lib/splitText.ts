import type { Chunk } from "@/data/samples";

const MAX_CHUNKS = 16;
const MAX_LENGTH = 1500;

/** Titles are the opening words, cut between words. */
function titleOf(text: string) {
  if (text.length <= 48) return text;
  return `${text.slice(0, 48).replace(/[\s,;:]+\S*$/, "")}…`;
}

/** Splits text into memories without AI: by heading, list item and paragraph, or by sentence. */
export function splitText(text: string): Chunk[] {
  const parts: string[] = [];
  let paragraph = "";
  let heading = "";

  const finish = () => {
    if (paragraph) parts.push(heading ? `${heading}: ${paragraph}` : paragraph);
    if (paragraph) heading = "";
    paragraph = "";
  };

  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim();
    const item = line.match(/^(?:[-•*]|\d+[.)])\s+(.*)/);
    if (!line) finish();
    else if (/^#+\s/.test(line)) {
      finish();
      heading = line.replace(/^#+\s*/, "");
    } else if (item) {
      finish();
      paragraph = item[1];
    } else paragraph += (paragraph ? " " : "") + line;
  }
  finish();
  if (parts.length === 0 && heading) parts.push(heading);

  const units = parts.length === 1 ? (parts[0].match(/[^.!?]+(?:[.!?]+|$)/g) ?? parts).map((s) => s.trim()).filter(Boolean) : parts;

  // Longer texts are grouped, so every part of them still ends up somewhere in the palace.
  const perChunk = Math.ceil(units.length / MAX_CHUNKS);
  const chunks: Chunk[] = [];
  for (let i = 0; i < units.length; i += perChunk) {
    const content = units.slice(i, i + perChunk).join("\n\n").slice(0, MAX_LENGTH);
    chunks.push({ title: titleOf(units[i]), content });
  }
  return chunks;
}
