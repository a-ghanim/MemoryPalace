import { describe, expect, it, vi } from "vitest";
import { addressKey } from "../server/address";

// As in limits.test.ts: the burst limit never touches the database.
vi.mock("../server/db", () => ({ db: {} }));

const { slowDown, LimitReached } = await import("../server/limits");

describe("addressKey", () => {
  it("leaves IPv4 whole", () => {
    expect(addressKey("203.0.113.7")).toBe("203.0.113.7");
  });

  it("cuts IPv6 to its first four groups", () => {
    expect(addressKey("2001:db8:1234:5678:9abc:def0:1234:5678")).toBe("2001:db8:1234:5678::/64");
  });

  it("gives every address in one /64 the same key, however it is written", () => {
    const key = "2001:db8:0:1::/64";
    for (const address of ["2001:db8:0:1::1", "2001:DB8:0000:0001:ffff:ffff:ffff:ffff", "2001:0db8::1:0:0:0:5"]) {
      expect(addressKey(address)).toBe(key);
    }
  });

  it("opens :: wherever it stands", () => {
    expect(addressKey("::1")).toBe("0:0:0:0::/64");
    expect(addressKey("fe80::1%en0")).toBe("fe80:0:0:0::/64");
    expect(addressKey("2001:db8::")).toBe("2001:db8:0:0::/64");
    expect(addressKey("2001:db8::5:6:7:8")).toBe("2001:db8:0:0::/64");
    expect(addressKey("2001::1:2:3:4:5")).toBe("2001:0:0:1::/64");
  });

  it("keeps neighbouring blocks apart", () => {
    expect(addressKey("2001:db8:0:1::1")).not.toBe(addressKey("2001:db8:0:2::1"));
  });

  it("reads IPv4 written as IPv6 as that IPv4 address", () => {
    expect(addressKey("::ffff:203.0.113.7")).toBe("203.0.113.7");
    expect(addressKey("::ffff:cb00:7107")).toBe("203.0.113.7");
    expect(addressKey("::ffff:203.0.113.8")).not.toBe(addressKey("::ffff:203.0.113.7"));
  });

  it("leaves what is not an address as it is", () => {
    for (const text of ["local", "undefined", "a:b", "1::2::3:zz", "1:2:3:4:5:6:7:8:9"]) expect(addressKey(text)).toBe(text);
  });
});

describe("the burst limit on IPv6", () => {
  it("counts one /64 as one visitor", () => {
    const from = (ip: string) => ({ headers: { "cf-connecting-ip": ip }, ip }) as any;
    for (let i = 0; i < 90; i++) slowDown(from(`2001:db8:9:9::${i.toString(16)}`));
    expect(() => slowDown(from("2001:db8:9:9:aaaa::1"))).toThrow(LimitReached);
    expect(() => slowDown(from("2001:db8:9:a::1"))).not.toThrow();
  });
});
