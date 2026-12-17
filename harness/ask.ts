import { existsSync, readFileSync } from "node:fs";
import type { Ask } from "../shared/writer";
import { MODEL, dollarsFor, generateJson, type Usage } from "../server/ai";

// The key comes from .dev.vars, the same file the app reads when it runs locally.
if (!process.env.AI_API_KEY && existsSync(".dev.vars")) {
  for (const line of readFileSync(".dev.vars", "utf8").split("\n")) {
    const match = line.match(/^\s*AI_API_KEY\s*=\s*"?([^"\s]+)"?\s*$/);
    if (match) process.env.AI_API_KEY = match[1];
  }
}
if (!process.env.AI_API_KEY) throw new Error("Put AI_API_KEY=<your Claude API key> in .dev.vars first.");

export interface Meter {
  dollars: number;
  steps: { step: string; model: string; seconds: number; tokensIn: number; tokensOut: number }[];
}

/** Asks Claude through the same code the app uses, keeping count of time and money. */
export function meteredAsk(meter: Meter): Ask {
  return async ({ step, system, prompt, maxTokens, care }) => {
    const began = Date.now();
    const used: Usage = { tokensIn: 0, tokensOut: 0 };
    try {
      return await generateJson({ system, prompt, maxTokens, care, used });
    } finally {
      meter.steps.push({ step, model: MODEL, seconds: Math.round((Date.now() - began) / 100) / 10, ...used });
      meter.dollars += dollarsFor(used);
    }
  };
}
