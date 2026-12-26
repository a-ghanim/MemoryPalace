import { afterEach, describe, expect, it, vi } from "vitest";

// A stand-in for the Claude API: one reply with its model and usage, and no network.
vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    beta = {
      messages: {
        stream: () => ({
          finalMessage: async () => ({ model: "claude-test", stop_reason: "end_turn", content: [{ type: "text", text: "the answer" }], usage: { input_tokens: 12, output_tokens: 34 } }),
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
    await generateText({ system: "a private system", prompt: "a private prompt" });
    expect(log.mock.calls).toEqual([["Claude call: model=claude-test input_tokens=12 output_tokens=34"]]);
  });
});
