import { describe, expect, it, vi } from "vitest";

// places.ts reaches the database through ./db, which needs the Durable Object. The shape of a request never touches it.
vi.mock("../server/db", () => ({ db: {} }));

const { makeInput } = await import("../server/places");

const room = (images: unknown) => makeInput.safeParse({ name: "My room", quality: "draft", portrait: false, images });
const photo = "data:image/jpeg;base64,AAAA";

describe("what a request for a room may hold", () => {
  it("takes 1 to 64 JPEG photos", () => {
    expect(room([photo]).success).toBe(true);
    expect(room(Array(64).fill(photo)).success).toBe(true);
    expect(room([]).success).toBe(false);
    expect(room(Array(65).fill(photo)).success).toBe(false);
    expect(room(["not a photo"]).success).toBe(false);
  });

  it("refuses a long list without a fault for each item", () => {
    const reply = room(Array(100_000).fill(0));
    expect(reply.success).toBe(false);
    expect(reply.error?.issues).toHaveLength(1);
  });
});
