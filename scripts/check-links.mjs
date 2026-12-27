// Checks the live site, every webcam page link and every camera image source.
import { readFileSync, appendFileSync } from "node:fs";
import { WEBCAM_SOURCES } from "../webcam-sources.js";

const SITE = "https://www.snowbuddy.co.uk";
const UA = "Mozilla/5.0 (compatible; SnowBuddySnapshotBot/1.0; +https://www.snowbuddy.co.uk)";

async function get(url, attempt = 1) {
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(20000) });
    const body = Buffer.from(await res.arrayBuffer());
    return {
      status: res.status,
      type: res.headers.get("content-type") || "",
      modified: res.headers.get("last-modified"),
      final: res.url,
      body,
    };
  } catch (err) {
    if (attempt < 2) return get(url, attempt + 1);
    return { status: 0, type: "", error: err.cause?.code || err.name, body: Buffer.alloc(0) };
  }
}

// Page links are skipped where the site's robots.txt asks bots not to fetch them.
const robots = new Map();
async function allowed(url) {
  const { origin, pathname } = new URL(url);
  if (!robots.has(origin)) {
    robots.set(origin, get(`${origin}/robots.txt`).then((r) => {
      if (r.status !== 200 || r.type.includes("html")) return [];
      const rules = [];
      let applies = false, inAgents = false;
      for (const raw of r.body.toString().split("\n")) {
        const [k, ...v] = raw.split("#")[0].split(":");
        const key = k.trim().toLowerCase(), value = v.join(":").trim();
        if (key === "user-agent") {
          applies = (inAgents && applies) || value === "*";
          inAgents = true;
        } else if (key) {
          inAgents = false;
          if (applies && value && (key === "allow" || key === "disallow")) {
            const re = new RegExp("^" + value.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*"));
            rules.push({ allow: key === "allow", re, length: value.length });
          }
        }
      }
      return rules;
    }));
  }
  const hits = (await robots.get(origin)).filter((r) => r.re.test(pathname));
  hits.sort((a, b) => b.length - a.length || b.allow - a.allow);
  return hits.length === 0 || hits[0].allow;
}

async function pool(items, fn, size = 4) {
  const out = [];
  let next = 0;
  await Promise.all(Array.from({ length: size }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  }));
  return out;
}

const lines = [];
const report = (line) => {
  lines.push(line);
  console.log(line);
};
const why = (r) => r.error || `HTTP ${r.status}`;

// 1. Live site
const sitemap = readFileSync("public/sitemap.xml", "utf8");
const sitePages = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
const siteResults = await pool(sitePages, async (url) => ({ url, r: await get(url) }));
const siteBad = siteResults.filter(({ r }) => r.status !== 200);
report(`SITE pages: ${sitePages.length - siteBad.length}/${sitePages.length} OK`);
siteBad.forEach(({ url, r }) => report(`SITE FAIL ${why(r)} ${url}`));

const windy = readFileSync("src/components/SnowHeatmap.tsx", "utf8").match(/https:\/\/embed\.windy\.com[^"]+/)[0];
const meteo = "https://api.open-meteo.com/v1/forecast?latitude=45.43&longitude=6.60&current=snowfall&hourly=snow_depth";
for (const [name, url] of [["WINDY map", windy], ["OPEN-METEO forecast", meteo]]) {
  const r = await get(url);
  report(`${name}: ${r.status === 200 ? "OK" : "FAIL " + why(r)}`);
}

// 2. Webcam page links
const resorts = readFileSync("src/data/resorts.ts", "utf8");
const links = [...new Set([...resorts.matchAll(/"(https:\/\/[^"]+)"/g)].map((m) => m[1]))];
const linkResults = await pool(links, async (url) => {
  if (!(await allowed(url))) return { url, skipped: true };
  return { url, r: await get(url) };
});
const skipped = linkResults.filter((x) => x.skipped);
const dead = linkResults.filter((x) => !x.skipped && x.r.status !== 200);
report(`LINKS: ${links.length - skipped.length - dead.length} OK, ${dead.length} failing, ${skipped.length} not checked (robots.txt), of ${links.length}`);
dead.forEach(({ url, r }) => report(`LINK FAIL ${why(r)} ${url}`));
linkResults
  .filter((x) => !x.skipped && x.r.status === 200 && new URL(x.r.final).pathname === "/" && new URL(x.url).pathname !== "/")
  .forEach(({ url, r }) => report(`LINK REDIRECTS TO HOME ${url} -> ${r.final}`));
for (const host of new Set(skipped.map((x) => new URL(x.url).host))) {
  report(`LINK SKIPPED ${host}: ${skipped.filter((x) => new URL(x.url).host === host).length}`);
}

// 3. Camera image sources
const cams = await pool(Object.entries(WEBCAM_SOURCES), async ([key, url]) => ({ key, url, r: await get(url) }));
const broken = cams.filter(({ r }) => r.status !== 200 || !r.type.startsWith("image/"));
report(`CAMERAS: ${cams.length - broken.length}/${cams.length} return an image`);
broken.forEach(({ key, url, r }) =>
  report(`CAM FAIL ${key} ${r.status === 200 ? "not an image (" + r.type + ")" : why(r)} ${url}`));

const good = cams.filter((c) => !broken.includes(c));
let undated = 0;
for (const { key, url, r } of good) {
  if (!r.modified) { undated++; continue; }
  const hours = (Date.now() - Date.parse(r.modified)) / 3600000;
  if (hours > 24) report(`CAM STALE ${key} last changed ${Math.round(hours / 24)} days ago ${url}`);
  if (r.body.length < 4000) report(`CAM TINY ${key} ${r.body.length} bytes ${url}`);
}
report(`CAMERAS with no date header (age unknown): ${undated}`);

// Identical bytes under different names usually means a placeholder picture.
const byHash = new Map();
const { createHash } = await import("node:crypto");
for (const c of good) {
  const h = createHash("sha1").update(c.r.body).digest("hex");
  byHash.set(h, [...(byHash.get(h) || []), c.key]);
}
for (const keys of byHash.values()) if (keys.length > 1) report(`CAM DUPLICATE IMAGE ${keys.join(" ")}`);

if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, "```\n" + lines.join("\n") + "\n```\n");
}
