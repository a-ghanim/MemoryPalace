// Writes the details of saved worlds again, keeping their checked trips and places. For trying
// a change to the details step without paying for whole worlds.
//   npx tsx harness/redetail.ts <out folder> <world.json> [<world.json> ...]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import type { Places, Trips, World } from "../shared/world";
import { assemble, writeDetails } from "../shared/writer";
import { meteredAsk, type Meter } from "./ask";

const [folder, ...files] = process.argv.slice(2);
mkdirSync(folder, { recursive: true });

await Promise.all(files.map(async (file) => {
  const world = JSON.parse(readFileSync(file, "utf8")) as World;
  const trips: Trips = { title: world.title, idea: world.idea, traveller: world.traveller, pulse: world.pulse, serves: world.serves, loops: world.loops };
  const places: Places = { setting: world.setting, zones: world.zones, parts: world.parts.map(({ id, zone, x, level, size }) => ({ id, zone, x, level, size })) };
  const meter: Meter = { dollars: 0, steps: [] };
  const started = Date.now();
  const details = await writeDetails(trips, meteredAsk(meter));
  writeFileSync(join(folder, basename(file)), JSON.stringify(assemble(trips, places, details)));
  console.log(`${basename(file)}: ${Math.round((Date.now() - started) / 1000)}s, $${meter.dollars.toFixed(3)}`);
}));
