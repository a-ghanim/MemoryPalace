import { afterEach, describe, expect, it, vi } from "vitest";

// A stand-in for the Claude API: one reply with its model and usage, and no network.
const reply = vi.hoisted(() => ({ usage: {} as object }));
vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    beta = {
      messages: {
        stream: () => ({
          finalMessage: async () => ({ model: "claude-test", stop_reason: "end_turn", content: [{ type: "text", text: "the answer" }], usage: reply.usage }),
        }),
      },
    };
  },
}));

const { generateText } = await import("../server/ai");

describe("the log line for a Claude call", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("names the model and the tokens, and nothing that was said", async () => {
    vi.stubEnv("AI_API_KEY", "test");
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    reply.usage = { input_tokens: 12, output_tokens: 34 };
    await generateText({ system: "a private system", prompt: "a private prompt" });
    expect(log.mock.calls).toEqual([["Claude call: model=claude-test input_tokens=12 output_tokens=34"]]);
  });

  it("has a line for every model run, when a declined request is run again on another", async () => {
    vi.stubEnv("AI_API_KEY", "test");
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    reply.usage = {
      input_tokens: 12,
      output_tokens: 34,
      iterations: [
        { type: "message", model: "claude-first", input_tokens: 10, output_tokens: 1 },
        { type: "fallback_message", model: "claude-test", input_tokens: 12, output_tokens: 34 },
      ],
    };
    await generateText({ system: "a private system", prompt: "a private prompt" });
    expect(log.mock.calls).toEqual([
      ["Claude call: model=claude-first input_tokens=10 output_tokens=1"],
      ["Claude call: model=claude-test input_tokens=12 output_tokens=34"],
    ]);
  });
});
