import type { Ask } from "../shared/writer";
import { CAREFUL_MODEL, QUICK_MODEL, optionsFor, parseJsonReply, readReply } from "../server/ai";

/** US dollars per million tokens, from Cloudflare's price list. */
const PRICES: Record<string, [number, number]> = {
  "@cf/openai/gpt-oss-120b": [0.35, 0.75],
  "@cf/openai/gpt-oss-20b": [0.2, 0.3],
  "@cf/google/gemma-4-26b-a4b-it": [0.1, 0.3],
};
const DOOR = process.env.HARNESS_AI ?? "http://localhost:8790";

export interface Meter {
  dollars: number;
  steps: { step: string; seconds: number; tokensIn: number; tokensOut: number }[];
}

interface Override {
  careful?: string;
  quick?: string;
  /** Reasoning effort by step, or under "all". */
  effort?: Record<string, string>;
}

/** Asks the open models through the local door, keeping count of time and money. */
export function meteredAsk(meter: Meter, override: Override = {}): Ask {
  return async ({ step, system, prompt, maxTokens, care }) => {
    const model = care !== "quick" ? override.careful ?? CAREFUL_MODEL : override.quick ?? QUICK_MODEL;
    for (let attempt = 1; ; attempt++) {
      const began = Date.now();
      const used = { tokensIn: 0, tokensOut: 0 };
      try {
        const body: Record<string, unknown> = { model, ...optionsFor(model, { system, prompt, maxTokens, effort: care === "careful" ? "medium" : "low" }) };
        const effort = override.effort?.[step] ?? override.effort?.all;
        if (effort && model.includes("gpt-oss")) body.reasoning_effort = effort;
        const response = await fetch(DOOR, { method: "POST", body: JSON.stringify(body) });
        if (!response.ok || !response.body) throw new Error(`AI ${response.status}: ${(await response.text()).slice(0, 300)}`);
        return parseJsonReply(await readReply(response.body, used));
      } catch (error) {
        if (attempt >= 2) throw error;
      } finally {
        const [input, output] = PRICES[model] ?? [0, 0];
        meter.steps.push({ step, seconds: Math.round((Date.now() - began) / 100) / 10, ...used });
        meter.dollars += (used.tokensIn * input + used.tokensOut * output) / 1e6;
      }
    }
  };
}
