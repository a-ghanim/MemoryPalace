/**
 * Text generation on open models.
 *
 * Default: Cloudflare Workers AI, through the Worker's AI binding, so there is no key.
 * Alternative: any OpenAI-compatible endpoint (Ollama, Groq, Gemini, OpenRouter...) by
 * setting AI_BASE_URL, AI_API_KEY and AI_MODEL.
 */

export const QUICK_MODEL = "@cf/google/gemma-4-26b-a4b-it";

/** Larger and better at getting a whole system right. Used once per new world, for its plan. */
export const CAREFUL_MODEL = "@cf/openai/gpt-oss-120b";

const TIMEOUT_MS = 120_000;

let workersAI: Ai | undefined;

export function useWorkersAI(binding: Ai) {
  workersAI = binding;
}

export function aiConfigured(): boolean {
  return Boolean(process.env.AI_BASE_URL || workersAI);
}

export interface Usage {
  tokensIn: number;
  tokensOut: number;
}

interface GenerateOptions {
  system: string;
  prompt: string;
  maxTokens?: number;
  /** A Workers AI model to use in place of the usual one. */
  model?: string;
  /** How long a reasoning model may think. */
  effort?: "low" | "medium" | "high";
  /** Filled in with the tokens spent, for anyone keeping count. */
  used?: Usage;
}

/** What each model needs to be asked. */
export function optionsFor(model: string, { system, prompt, maxTokens = 6_000, effort = "low" }: GenerateOptions) {
  const request = {
    messages: [
      { role: "system", content: system },
      { role: "user", content: prompt },
    ],
    max_tokens: maxTokens,
    temperature: 0.5,
    stream: true,
    stream_options: { include_usage: true },
  };
  return model.includes("gpt-oss")
    ? { ...request, reasoning_effort: effort }
    : { ...request, chat_template_kwargs: { enable_thinking: false } };
}

async function openStream({ model = QUICK_MODEL, ...options }: GenerateOptions) {
  const request = optionsFor(model, options);

  const baseUrl = process.env.AI_BASE_URL;
  if (baseUrl) {
    const response = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(process.env.AI_API_KEY ? { Authorization: `Bearer ${process.env.AI_API_KEY}` } : {}),
      },
      body: JSON.stringify({ ...request, model: process.env.AI_MODEL }),
    });
    if (!response.ok || !response.body) {
      throw new Error(`AI provider answered ${response.status}`);
    }
    return response.body;
  }

  if (!workersAI) throw new Error("AI service not configured");
  return (await workersAI.run(model as any, request as any)) as unknown as ReadableStream<Uint8Array>;
}

export async function generateText(options: GenerateOptions): Promise<string> {
  return readReply(await openStream(options), options.used);
}

/** Reads a streamed answer to its end, or until time is up. */
export async function readReply(stream: ReadableStream<any>, used?: Usage): Promise<string> {
  const reader = stream.pipeThrough(new TextDecoderStream()).getReader();
  const timer = setTimeout(() => reader.cancel(new Error("timeout")).catch(() => {}), TIMEOUT_MS);

  let buffer = "";
  let text = "";
  let spent: Usage = { tokensIn: 0, tokensOut: 0 };
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += value;
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (!data || data === "[DONE]") continue;
        const event = JSON.parse(data);
        const delta = event.choices?.[0]?.delta?.content ?? event.response;
        if (typeof delta === "string") text += delta;
        if (event.usage && used) {
          spent = { tokensIn: event.usage.prompt_tokens ?? 0, tokensOut: event.usage.completion_tokens ?? 0 };
        }
      }
    }
  } finally {
    clearTimeout(timer);
    if (used) {
      used.tokensIn += spent.tokensIn;
      used.tokensOut += spent.tokensOut;
    }
  }

  if (!text.trim()) throw new Error("The AI returned an empty response");
  return text;
}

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
  const first = await generateText(options);
  try {
    return parseJsonReply<T>(first);
  } catch {
    return parseJsonReply<T>(await generateText(options));
  }
}
