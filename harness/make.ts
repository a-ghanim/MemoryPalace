// Makes worlds from the command line. Each one is saved as JSON with a receipt beside it.
//   npx tsx harness/make.ts <folder> "<topic>" "<topic>"        topics, named by their words
//   npx tsx harness/make.ts <folder> --list topics.json [n]     a list of {id, text}, n at a time
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { writeWorld } from "../shared/writer";
import { meteredAsk, type Meter } from "./ask";

const [folder, ...rest] = process.argv.slice(2);
mkdirSync(folder, { recursive: true });

const fromList = rest[0] === "--list";
const jobs: { id: string; text: string }[] = fromList
  ? JSON.parse(readFileSync(rest[1], "utf8"))
  : rest.map((text) => ({ id: text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 40), text }));
const together = fromList ? Number(rest[2] ?? 3) : 3;

async function make({ id, text }: { id: string; text: string }) {
  const file = join(folder, `${id}.json`);
  if (fromList && existsSync(file)) return;
  const meter: Meter = { dollars: 0, steps: [] };
  const started = Date.now();
  const receipt = (extra: object) =>
    writeFileSync(join(folder, `${id}.receipt.json`), JSON.stringify({ id, seconds: Math.round((Date.now() - started) / 1000), dollars: Number(meter.dollars.toFixed(5)), steps: meter.steps, ...extra }, null, 1));
  try {
    const world = await writeWorld(text, meteredAsk(meter));
    writeFileSync(file, JSON.stringify(world));
    receipt({ ok: true, title: world.title, parts: world.parts.length, links: world.links.length });
    console.log(`${id}: made in ${Math.round((Date.now() - started) / 1000)}s for $${meter.dollars.toFixed(4)}`);
  } catch (error) {
    receipt({ ok: false, error: String((error as Error).message ?? error) });
    console.log(`${id}: FAILED after ${Math.round((Date.now() - started) / 1000)}s, ${(error as Error).message}`);
  }
}

const queue = [...jobs];
await Promise.all(Array.from({ length: together }, async () => {
  for (let job = queue.shift(); job; job = queue.shift()) await make(job);
}));
