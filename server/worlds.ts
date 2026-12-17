import { writeWorld as write, type Progress } from "@shared/writer";
import type { World } from "@shared/world";
import { MODEL, dollarsFor, generateJson, type Usage } from "./ai";

export interface Receipt {
  seconds: number;
  dollars: number;
  steps: { step: string; model: string; seconds: number; tokensIn: number; tokensOut: number }[];
}

export async function writeWorld(topic: string, progress?: Progress): Promise<{ world: World; receipt: Receipt }> {
  const started = Date.now();
  const steps: Receipt["steps"] = [];
  let dollars = 0;

  const world = await write(
    topic,
    async ({ step, system, prompt, maxTokens, care }) => {
      const began = Date.now();
      const used: Usage = { tokensIn: 0, tokensOut: 0 };
      try {
        return await generateJson({ system, prompt, maxTokens, care, used });
      } finally {
        steps.push({ step, model: MODEL, seconds: Math.round((Date.now() - began) / 100) / 10, ...used });
        dollars += dollarsFor(used);
      }
    },
    progress,
  );
  const receipt = { seconds: Math.round((Date.now() - started) / 1000), dollars, steps };
  console.log(`World "${world.title}": ${receipt.seconds}s, $${dollars.toFixed(3)}, ${steps.map((s) => `${s.step} ${s.seconds}s`).join(", ")}`);
  return { world, receipt };
}
