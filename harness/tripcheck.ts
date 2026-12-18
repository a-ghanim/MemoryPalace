/** Without a browser: every hop of every trip has a connection that lights when that trip is shown. */
import { readFileSync } from "node:fs";
import { linksOf, type World } from "../shared/world";

let bad = 0;
for (const file of process.argv.slice(2)) {
  const world = JSON.parse(readFileSync(file, "utf8")) as World;
  const links = linksOf(world);
  world.loops.forEach((loop, index) => {
    loop.steps.forEach((step, i) => {
      const next = loop.steps[i + 1] ?? (loop.returns ? loop.steps[0] : undefined);
      if (!next || next.part === step.part) return;
      if (!links.some((link) => link.from === step.part && link.to === next.part && link.loops.includes(index))) {
        bad++;
        console.log(`${file}: trip ${index + 1} ${step.part} -> ${next.part} would stay dark`);
      }
    });
  });
}
console.log(bad ? `${bad} dark hops` : "every hop of every trip lights");
process.exit(bad ? 1 : 0);
