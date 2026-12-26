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
  /** A JPEG to look at, as base64 without the data: prefix. */
  image?: string;
}

/**
 * One line in the log for each model run: the model and the tokens it spent. No words, nobody named. When a declined
 * request is run again on another model, the API's top counts are only the second one's, so each run has its own line.
 */
function logUsage({ model, usage }: Pick<Anthropic.Beta.BetaMessage, "model" | "usage">) {
  for (const run of usage.iterations?.length ? usage.iterations : [{ ...usage, model }]) {
    console.log(`Claude call: model=${("model" in run && run.model) || model} input_tokens=${run.input_tokens} output_tokens=${run.output_tokens}`);
  }
}

export async function generateText({ system, prompt, care = "quick", maxTokens = 8_000, used, image }: GenerateOptions): Promise<string> {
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
      messages: [
        {
          role: "user",
          content: image
            ? [{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: image } }, { type: "text", text: prompt }]
            : prompt,
        },
      ],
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
  logUsage(message);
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

const PHOTO_CHECK = `You check a photo before World Labs turns it into a 3D room that only the person who sent it can walk.
Reply with JSON only: {"ok": true}, or {"ok": false, "why": "<reason>"} with one of these reasons:
- "sexual": nudity or sexual content of any kind.
- "violence": gore, injury, a dead body, or a weapon aimed at someone.
- "hate": hate symbols or slogans.
- "person": a person or people are the main subject, as in a portrait or a selfie. People small in a wider scene are fine.
- "not-a-place": not a place at all, such as a screenshot, a document, or a close-up of an object or an animal.
Anything else is ok: any room, building, street, garden or landscape, photographed or drawn.`;

const DECLINED: Record<string, string> = {
  sexual: "This photo can't be used: it looks sexual or shows nudity.",
  violence: "This photo can't be used: it shows violence or injury.",
  hate: "This photo can't be used: it shows a hate symbol.",
  person: "That photo shows a person. Use a photo of a room or a place.",
  "not-a-place": "Use a photo of a place: a room, a building, a street or a garden.",
};

/**
 * Looks at a visitor's photo before it goes to World Labs. Anything unclear is turned down:
 * a reply that can't be read, or a refusal to look, counts as a no.
 */
export async function checkPhoto(dataUrl: string): Promise<{ ok: true } | { ok: false; why: string }> {
  const image = dataUrl.replace(/^data:image\/jpeg;base64,/, "");
  let verdict: { ok?: unknown; why?: unknown };
  try {
    verdict = await generateJson({ system: PHOTO_CHECK, prompt: "Check this photo.", image, care: "quick", maxTokens: 200 });
  } catch (error) {
    if ((error as Error).message === "The AI declined to write this") return { ok: false, why: "This photo can't be used." };
    throw error;
  }
  if (verdict.ok === true) return { ok: true };
  return { ok: false, why: DECLINED[String(verdict.why)] ?? "This photo can't be used." };
}
