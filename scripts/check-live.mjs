// Loads the live La Tania page and home page in a real browser and saves screenshots.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

const SITE = "https://www.snowbuddy.co.uk";
mkdirSync("shots", { recursive: true });

for (const tier of ["base", "mid", "summit"]) {
  const res = await fetch(`${SITE}/webcam-snapshot/la-tania/${tier}.jpg?check=${Date.now()}`);
  const bytes = (await res.arrayBuffer()).byteLength;
  console.log(`LIVE camera ${tier}: HTTP ${res.status} ${res.headers.get("content-type")} ${bytes} bytes`);
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
page.on("pageerror", (e) => console.log(`LIVE page error: ${e.message}`));

await page.goto(`${SITE}/resorts/la-tania`, { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(8000);
console.log(`LIVE La Tania heading: ${await page.locator("h1").first().innerText()}`);
await page.screenshot({ path: "shots/la-tania.png", fullPage: true });

await page.goto(SITE, { waitUntil: "domcontentloaded", timeout: 60000 });
await page.locator("iframe").scrollIntoViewIfNeeded();
await page.waitForTimeout(20000);
await page.screenshot({ path: "shots/home.png" });
console.log(`LIVE La Tania card on home page: ${await page.locator('a[href="/resorts/la-tania"]').count()}`);
await browser.close();
