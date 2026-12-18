// Stills of the app for the case study: node harness/app-shot.mjs <out-folder>
import { chromium } from "playwright-core";
const out = process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: false, args: ["--headless=new", "--use-angle=metal", "--ignore-gpu-blocklist"] });
const faults = [];

async function session(viewport, scale) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: scale });
  page.on("pageerror", (e) => faults.push(e.message));
  await page.goto(process.env.SITE ?? "http://localhost:5012/");
  await page.waitForTimeout(3500);
  return page;
}
const settle = (page, ms = 2500) => page.waitForTimeout(ms);

const desk = await session({ width: 1440, height: 900 }, 1.5);
await desk.screenshot({ path: `${out}/1-home.jpg`, quality: 86 });
await desk.getByRole("button", { name: /twelve cranial nerves/ }).click();
await settle(desk, 5000);
await desk.getByRole("button", { name: /Stop 9:/ }).click();
await settle(desk);
await desk.screenshot({ path: `${out}/2-walk.jpg`, quality: 86 });
await desk.getByRole("button", { name: /Stop 12:/ }).click();
await settle(desk);
await desk.getByRole("button", { name: "Now recall it" }).click();
await settle(desk);
await desk.screenshot({ path: `${out}/3-recall-ask.jpg`, quality: 86 });
await desk.keyboard.type("olfactory, smell");
await desk.getByRole("button", { name: "Show me" }).click();
await settle(desk, 1200);
await desk.screenshot({ path: `${out}/4-recall-check.jpg`, quality: 86 });

const phone = await session({ width: 390, height: 844 }, 3);
await phone.getByRole("button", { name: /twelve cranial nerves/ }).click();
await settle(phone, 5000);
await phone.getByRole("button", { name: /Stop 3:/ }).click();
await settle(phone);
await phone.screenshot({ path: `${out}/5-phone-walk.jpg`, quality: 86 });

console.log(faults.length ? faults.join(" | ") : "ok");
await browser.close();
