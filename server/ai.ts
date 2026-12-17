import Anthropic from "@anthropic-ai/sdk";

/** Text generation on Claude, through the Claude API. The key is the AI_API_KEY secret. */

export const MODEL = "claude-opus-5-5";

/** US dollars per million tokens, input and output (thinking counts as output). */
export const PRICE = { input: 4, output: 20 } as const;

/** How hard Claude thinks: "careful" for getting a system right, "steady" for laying it out, "quick" for the rest. */
export type Care = "careful" | "steady" | "quick";
const EFFORT = { careful: "high", steady: "medium", quick: "low" } as const;

const TIMEOUT_MS = 300_000;

let client: Anthropic | undefined;

export function aiConfigured(): boolean {
  return Boolean(process.env.AI_API_KEY);
}

export interface Usage {
  tokensIn: number;
  tokensOut: number;
}

interface GenerateOptions {
  system: string;
  prompt: string;
  care?: Care;
  /** Room for the answer, on top of the thinking before it. */
  maxTokens?: number;
  /** Filled in with the tokens spent, for anyone keeping count. */
  used?: Usage;
}

export async function generateText({ system, prompt, care = "quick", maxTokens = 8_000, used }: GenerateOptions): Promise<string> {
  if (!aiConfigured()) throw new Error("AI service not configured");
  client ??= new Anthropic({ apiKey: process.env.AI_API_KEY });

  const stream = client.beta.messages.stream(
    {
      model: MODEL,
      // Thinking is always on for this model and counts towards this limit.
      max_tokens: maxTokens + 24_000,
      output_config: { effort: EFFORT[care] },
      // On a safety decline, the API re-runs the request on a fallback model.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system,
      messages: [{ role: "user", content: prompt }],
    },
    { signal: AbortSignal.timeout(TIMEOUT_MS) },
  );

  let message;
  try {
    message = await stream.finalMessage();
  } catch (error) {
    // The provider's own message can mention billing or keys, so it goes to the log only.
    console.error("Claude request failed:", error);
    if (error instanceof Anthropic.RateLimitError) throw new Error("The AI is busy. Try again in a minute.");
    if (error instanceof Anthropic.APIError) throw new Error("The AI is unavailable right now. Try again later.");
    throw error;
  }
  if (used) {
    used.tokensIn += message.usage.input_tokens;
    used.tokensOut += message.usage.output_tokens;
  }

  if (message.stop_reason === "refusal") throw new Error("The AI declined to write this");
  const text = message.content.map((block) => (block.type === "text" ? block.text : "")).join("");
  if (!text.trim()) throw new Error("The AI returned an empty response");
  return text;
}

export const dollarsFor = ({ tokensIn, tokensOut }: Usage) => (tokensIn * PRICE.input + tokensOut * PRICE.output) / 1e6;

/** The first whole {...} or [...] in some text, whatever comes before or after it. */
function firstValue(text: string): string | undefined {
  const start = text.search(/[{[]/);
  let depth = 0;
  let quoted = false;
  for (let i = start; i >= 0 && i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === "\\") i++;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === "{" || c === "[") depth++;
    else if ((c === "}" || c === "]") && --depth === 0) return text.slice(start, i + 1);
  }
  return undefined;
}

/** Parses JSON out of a model reply, tolerating code fences, stray prose and loose commas. */
export function parseJsonReply<T = any>(text: string): T {
  const cleaned = text.replace(/```(?:json)?\s*/gi, "").trim();
  for (const attempt of [cleaned, firstValue(cleaned)]) {
    if (!attempt) continue;
    for (const version of [attempt, attempt.replace(/,(\s*[}\]])/g, "$1")]) {
      try {
        return JSON.parse(version);
      } catch {
        // try the next reading
      }
    }
  }
  throw new Error("AI response was not valid JSON");
}

/** Generates JSON, asking a second time if the first reply doesn't parse. */
export async function generateJson<T = any>(options: GenerateOptions): Promise<T> {
  try {
    return parseJsonReply<T>(await generateText(options));
  } catch (error) {
    if (!/valid JSON|empty response/.test((error as Error).message)) throw error;
    return parseJsonReply<T>(await generateText(options));
  }
}
