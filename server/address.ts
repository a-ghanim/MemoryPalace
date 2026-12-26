/**
 * The key a visitor's network address is counted under. One person on IPv6 holds a whole /64 of addresses
 * and can use a new one for every request, so IPv6 is counted by that block, its first 64 bits. IPv4 stays
 * whole, also when it arrives written as IPv6 (::ffff:192.0.2.1). Anything else is left as it is.
 */
export function addressKey(address: string): string {
  let text = address.split("%")[0].toLowerCase();
  if (!text.includes(":")) return address;

  // An IPv4 address written as the last part stands for the last two groups.
  const dotted = text.match(/(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (dotted) {
    const [a, b, c, d] = dotted.slice(1).map(Number);
    text = `${text.slice(0, dotted.index)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }

  // "::" stands for as many groups of zeros as it takes to make eight.
  const [head, tail, more] = text.split("::");
  if (more !== undefined) return address;
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  if (groups.length !== 8 || !groups.every((group) => /^[0-9a-f]{1,4}$/.test(group))) return address;

  const n = groups.map((group) => parseInt(group, 16));
  if (n.slice(0, 5).every((x) => x === 0) && n[5] === 0xffff) return [n[6] >> 8, n[6] & 255, n[7] >> 8, n[7] & 255].join(".");
  return `${n.slice(0, 4).map((x) => x.toString(16)).join(":")}::/64`;
}
