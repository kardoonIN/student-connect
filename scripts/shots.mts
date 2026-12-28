// Takes phone and desktop screenshots: node scripts/shots.mts <out folder> "<sample person or ->" /path /path2
import { chromium } from "playwright-core";
import { browserChannel } from "./browser-channel.mts";
const [out, person, ...paths] = process.argv.slice(2);
const base = process.env.BASE ?? "http://localhost:3100";
const browser = await chromium.launch({ channel: browserChannel() });
await Promise.all([["phone", 360, 780], ["desktop", 1360, 860]].map(async ([label, width, height]) => {
  const ctx = await browser.newContext({ viewport: { width: +width, height: +height }, colorScheme: process.env.DARK ? "dark" : "light" });
  const page = await ctx.newPage();
  page.on("pageerror", e => console.log(label, "PAGE ERROR", e.message));
  page.on("console", m => m.type() === "error" && console.log(label, "CONSOLE", m.text().slice(0, 300)));
  if (person !== "-") {
    await page.goto(base + "/signin");
    await page.getByRole("button", { name: `Use ${person}` }).click();
    await page.waitForURL(base + "/");
  }
  for (const p of paths) {
    await page.goto(base + p, { waitUntil: "networkidle" });
    // Anything past the right edge is a mistake, unless it sits in a list made for sideways scrolling or is a floating picture.
    const wide = await page.evaluate(() => [...document.querySelectorAll("main *")].filter(e => e.getBoundingClientRect().right > innerWidth + 1 && !e.closest(".scroller, [aria-hidden], .tile, article") && e.tagName !== "IMG").slice(0, 3).map(e => `${e.tagName}.${String(e.className).slice(0, 60)}`));
    if (wide.length) console.log(label, p, "TOO WIDE:", wide.join(" | "));
    await page.screenshot({ path: `${out}/${label}-${person.split(" ")[0]}${p.replace(/[^a-z0-9]+/gi, "_")}.png`, fullPage: !process.env.FOLD });
  }
}));
await browser.close();
