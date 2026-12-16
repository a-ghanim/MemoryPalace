import { writeWorld as write, type Progress } from "@shared/writer";
import type { World } from "@shared/world";
import { CAREFUL_MODEL, QUICK_MODEL, generateJson, type Usage } from "./ai";

/** US dollars per million tokens, from Cloudflare's price list. 1,000 neurons cost $0.011. */
const PRICES: Record<string, [input: number, output: number]> = {
  [CAREFUL_MODEL]: [0.35, 0.75],
  [QUICK_MODEL]: [0.1, 0.3],
};

export interface Receipt {
  seconds: number;
  dollars: number;
  neurons: number;
  steps: { step: string; model: string; seconds: number; tokensIn: number; tokensOut: number }[];
}

export async function writeWorld(topic: string, progress?: Progress): Promise<{ world: World; receipt: Receipt }> {
  const started = Date.now();
  const steps: Receipt["steps"] = [];
  let dollars = 0;

  const world = await write(
    topic,
    async ({ step, system, prompt, maxTokens, care }) => {
      const model = care !== "quick" ? CAREFUL_MODEL : QUICK_MODEL;
      const began = Date.now();
      const used: Usage = { tokensIn: 0, tokensOut: 0 };
      try {
        return await generateJson({ system, prompt, maxTokens, model, used, effort: care === "careful" ? "medium" : "low" });
      } finally {
        steps.push({ step, model, seconds: Math.round((Date.now() - began) / 100) / 10, ...used });
        dollars += (used.tokensIn * PRICES[model][0] + used.tokensOut * PRICES[model][1]) / 1e6;
      }
    },
    progress,
  );
  const receipt = { seconds: Math.round((Date.now() - started) / 1000), dollars, neurons: Math.round((dollars / 0.011) * 1000), steps };
  console.log(`World "${world.title}": ${receipt.seconds}s, ${receipt.neurons} neurons, ${steps.map((s) => `${s.step} ${s.seconds}s`).join(", ")}`);
  return { world, receipt };
}
