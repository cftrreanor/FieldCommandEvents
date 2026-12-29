// Screenshots every state in the HTML files beside this script, one full-page PNG each, into the folder above.
// Run from the repo root: node docs/design-reviews/2026-12-15-stripe-mockups-v2/source/shoot.js [file.html ...]
const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");

(async () => {
  const dir = __dirname;
  const out = path.resolve(dir, "..");
  const only = process.argv.slice(2);
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".html") && (!only.length || only.includes(f)));
  const browser = await chromium.launch();
  let count = 0;
  for (const f of files) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
    await page.goto("file://" + path.join(dir, f));
    await page.evaluate(() => document.fonts.ready);
    const screens = await page.$$eval("section.screen", (s) => s.map((x) => ({ id: x.dataset.id, name: x.dataset.name, wide: x.classList.contains("wide") })));
    for (const s of screens) {
      await page.setViewportSize({ width: s.wide ? 1100 : 390, height: s.wide ? 700 : 844 });
      await page.evaluate((key) => {
        document.body.classList.add("one");
        document.querySelectorAll("section.screen").forEach((x) => x.classList.toggle("on", x.dataset.id + "|" + x.dataset.name === key));
      }, s.id + "|" + s.name);
      const file = path.join(out, `${s.id}-${s.name}.png`);
      await page.screenshot({ path: file, fullPage: true });
      count++;
    }
    await page.close();
  }
  await browser.close();
  console.log(`${count} screenshots`);
})();
