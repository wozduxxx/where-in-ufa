// Снимки экранов и состояний для дизайна, документации и постера без WebGL.
// Запуск при работающем dev-сервере: node scripts/shoot.mjs [base]
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";

const BASE = process.argv[2] || "http://localhost:3000";
const OUT = path.resolve("design/screens");
fs.mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--lang=ru-RU"],
});

const MOBILE = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const DESKTOP = { width: 1440, height: 900, deviceScaleFactor: 1 };

async function page(viewport, { noWebGL = false, storage = {} } = {}) {
  const p = await browser.newPage();
  await p.setViewport(viewport);
  await p.evaluateOnNewDocument((storage, noWebGL) => {
    for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v);
    if (noWebGL) {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
        if (/webgl/.test(type)) return null;
        return orig.call(this, type, ...rest);
      };
    }
  }, storage, noWebGL);
  return p;
}

async function mapIdle(p, extra = 2500) {
  await p.waitForFunction(() => window.__map && window.__map.loaded() && window.__map.areTilesLoaded(), { timeout: 60000 }).catch(() => {});
  await new Promise((r) => setTimeout(r, extra));
}

async function shot(p, name, opts = {}) {
  const ext = opts.type === "webp" ? "webp" : "png";
  await p.screenshot({ path: path.join(OUT, `${name}.${ext}`), ...opts });
  console.log("✔", name);
}

const hideUi = `header, [role=toolbar], [class*=controls], [class*=routePill], section[aria-label], aside, [class*=toastWrap], nextjs-portal, .maplibregl-ctrl { display: none !important; }`;

// ——— мобильные ———
{
  const p = await page(MOBILE);
  await p.goto(`${BASE}/`, { waitUntil: "networkidle2" });
  await mapIdle(p);
  await shot(p, "m-01-home");
  await p.evaluate(() => window.__map.jumpTo({ center: [55.947, 54.7238], zoom: 14.6 }));
  await mapIdle(p);
  await shot(p, "m-02-center");
  await p.evaluate(() => window.__map.jumpTo({ center: [55.9528, 54.7195], zoom: 16.4 }));
  await mapIdle(p, 3500);
  await shot(p, "m-03-park-closeup");
  await p.addStyleTag({ content: hideUi });
  await shot(p, "bg-m-park");
  await p.close();
}
{
  const p = await page(MOBILE);
  await p.goto(`${BASE}/place/opera`, { waitUntil: "networkidle2" });
  await mapIdle(p, 3500);
  await shot(p, "m-04-place-half");
  await p.evaluate(() => document.querySelector("[class*=handle]")?.click());
  await new Promise((r) => setTimeout(r, 900));
  await shot(p, "m-05-place-full");
  await p.close();
}
{
  const p = await page(MOBILE);
  await p.goto(`${BASE}/place/lala-tulpan`, { waitUntil: "networkidle2" });
  await mapIdle(p, 2500);
  await p.evaluate(() => document.querySelector("[class*=handle]")?.click());
  await new Promise((r) => setTimeout(r, 700));
  await p.evaluate(() => [...document.querySelectorAll("button")].find((b) => /3D/.test(b.innerText))?.click());
  await new Promise((r) => setTimeout(r, 6000));
  await p.evaluate(() => {
    const body = document.querySelector("[data-snap]");
    const v = document.querySelector("[class*=viewer]");
    if (body && v) body.scrollTop = v.offsetTop - 120;
  });
  await new Promise((r) => setTimeout(r, 1500));
  await shot(p, "m-06-3d");
  await p.close();
}
{
  const p = await page(MOBILE, { storage: { "ufa.route.v1": JSON.stringify(["opera", "nesterov", "aksakov-park", "friendship"]) } });
  await p.goto(`${BASE}/`, { waitUntil: "networkidle2" });
  await mapIdle(p);
  await p.evaluate(() => window.__map.jumpTo({ center: [55.951, 54.7195], zoom: 13.9 }));
  await mapIdle(p);
  await p.evaluate(() => [...document.querySelectorAll("button")].find((b) => /Мой маршрут/.test(b.innerText))?.click());
  await new Promise((r) => setTimeout(r, 1200));
  await shot(p, "m-07-route");
  await p.close();
}
{
  const p = await page(MOBILE);
  await p.goto(`${BASE}/about`, { waitUntil: "networkidle2" });
  await new Promise((r) => setTimeout(r, 800));
  await shot(p, "m-08-about");
  await p.goto(`${BASE}/`, { waitUntil: "networkidle2" });
  await mapIdle(p, 1500);
  await p.evaluate(() => document.querySelector("[class*=handle]")?.click());
  await new Promise((r) => setTimeout(r, 900));
  await shot(p, "m-09-list");
  await p.close();
}
{
  const p = await page(MOBILE, { noWebGL: true });
  await p.goto(`${BASE}/`, { waitUntil: "networkidle2" });
  await new Promise((r) => setTimeout(r, 2500));
  await shot(p, "m-10-no-webgl");
  await p.goto(`${BASE}/offline.html`, { waitUntil: "networkidle2" });
  await shot(p, "m-11-offline");
  await p.close();
}

// ——— компьютер ———
{
  const p = await page(DESKTOP);
  await p.goto(`${BASE}/`, { waitUntil: "networkidle2" });
  await mapIdle(p);
  await shot(p, "d-01-home");
  await p.goto(`${BASE}/place/philharmonic`, { waitUntil: "networkidle2" });
  await mapIdle(p, 4000);
  await shot(p, "d-02-place");
  // постер для браузеров без WebGL: центр города без интерфейса
  await p.evaluate(() => window.__map.jumpTo({ center: [55.95, 54.726], zoom: 14.2 }));
  await mapIdle(p, 4000);
  await p.addStyleTag({ content: hideUi });
  await shot(p, "poster", { type: "webp", quality: 80 });
  await p.close();
}

await browser.close();
fs.copyFileSync(path.join(OUT, "poster.webp"), path.resolve("public/poster.webp"));
console.log("poster → public/poster.webp");
