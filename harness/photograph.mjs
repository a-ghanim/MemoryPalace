// Takes three pictures of each world: the whole, its first hollow part up close, and the inside.
//   npm run dev        (in another terminal)
//   node harness/photograph.mjs harness/out/*.json
// Uses the Chrome on this computer, or the browser named in CHROME_PATH.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright-core";

const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" }),
  headless: false,
  args: ["--headless=new", "--use-angle=metal", "--ignore-gpu-blocklist"],
});

for (const file of process.argv.slice(2).filter((name) => !name.endsWith(".receipt.json"))) {
  const world = JSON.parse(readFileSync(file, "utf8"));
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const faults = new Set();
  page.on("pageerror", (error) => faults.add(error.message));
  await page.goto(`http://localhost:5012/still.html?file=${encodeURIComponent(resolve(file))}`);
  await page.waitForFunction(() => window.setView, null, { timeout: 20_000 });
  const shoot = async (name, view, wait) => {
    await page.evaluate((next) => window.setView(next), view);
    await page.waitForTimeout(wait);
    await page.screenshot({ path: file.replace(/\.json$/, `-${name}.jpg`), quality: 88 });
  };
  const room = world.parts.find((part) => part.inside);
  await shoot("whole", {}, 5_000);
  for (let trip = 0; trip < world.loops.length; trip++) await shoot(`trip${trip + 1}`, { trip }, 2_500);
  await shoot("close", { focus: (room ?? world.parts[0]).id }, 3_000);
  if (room) await shoot("inside", { inside: room.id }, 9_000);
  console.log(`${world.title}: ${faults.size ? [...faults].join(" | ") : "ok"}`);
  await page.close();
}
await browser.close();
