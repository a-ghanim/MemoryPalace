// Tries the trips step alone, to compare models and settings:
//   npx tsx harness/trips.ts <effort>[,<review effort>] "<topic>" "<topic>"
import { writeTrips } from "../shared/writer";
import { meteredAsk, type Meter } from "./ask";

const [effort, ...topics] = process.argv.slice(2);
const [write, review = write] = effort.split(",");

await Promise.all(
  topics.map(async (topic) => {
    const meter: Meter = { dollars: 0, steps: [] };
    const started = Date.now();
    const ask = meteredAsk(meter, { effort: { trips: write, "mend trips": write, "fact check": review } });
    try {
      const found = await writeTrips(topic, ask, () => {});
      const trips = found.loops.map(
        (loop) => `- ${loop.name}${loop.returns ? " (loop)" : ""}: ${loop.steps.map((step) => `${step.name} [${step.sends}]`).join(" > ")}`,
      );
      const times = meter.steps.map((each) => `${each.step} ${each.seconds}`).join(", ");
      console.log(`\n### ${topic} [${effort}] ${Math.round((Date.now() - started) / 1000)}s $${meter.dollars.toFixed(4)} ${times}\n${found.idea}\n${trips.join("\n")}`);
    } catch (error) {
      console.log(topic, "FAILED", error);
    }
  }),
);
