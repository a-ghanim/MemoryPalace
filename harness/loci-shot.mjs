// node harness/loci-shot.mjs out.jpg "room=flat.spz" "[x,y,z,tx,ty,tz]" [js-after]   (add &flip for a Spark sample scene)
import { chromium } from "playwright-core";
const [out, query, view, extra] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: false, args: ["--headless=new", "--use-angle=metal", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const faults = [];
page.on("pageerror", (e) => faults.push(e.message));
page.on("console", (m) => m.type() === "error" && faults.push(m.text()));
await page.goto(`http://localhost:5012/loci.html?${query}`);
await page.waitForFunction(() => window.ready, null, { timeout: 60_000 });
if (view) await page.evaluate((v) => window.look(...v), JSON.parse(view));
if (extra) console.log(JSON.stringify(await page.evaluate(extra)));
await page.waitForTimeout(2500);
await page.screenshot({ path: out, quality: 88 });
console.log(faults.length ? faults.join(" | ") : "ok");
await browser.close();
