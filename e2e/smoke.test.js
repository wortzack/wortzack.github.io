"use strict";
// The app in a real browser: it loads, a round can be played to its end, and after one visit it works
// without a network. Run with `npm run e2e` (needs the Playwright browser: `npx playwright install chromium`).
// Everything outside this server is blocked, so the run does not depend on Google or on the internet.
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..");
const SHOTS = path.join(ROOT, "e2e-results");
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2",
  ".mp3": "audio/mpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain",
  ".xml": "application/xml",
};

/** @type {import("node:http").Server} */
let server;
/** @type {import("playwright").Browser} */
let browser;
let base = "";

before(async () => {
  server = http.createServer((req, res) => {
    const file = path.join(ROOT, decodeURIComponent((req.url ?? "/").split("?")[0]));
    const target = file.endsWith(path.sep) || file === ROOT ? path.join(file, "index.html") : file;
    if (!target.startsWith(ROOT)) return res.writeHead(403).end();
    fs.readFile(target, (err, data) => {
      if (err) return res.writeHead(404).end();
      res.writeHead(200, { "content-type": TYPES[path.extname(target)] ?? "application/octet-stream" });
      res.end(data);
    });
  });
  await new Promise((done) => server.listen(0, () => done(undefined)));
  const address = server.address();
  // "localhost": the app registers its service worker only there or on https
  base = `http://localhost:${typeof address === "object" && address ? address.port : 0}/`;
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

/** a phone-sized page; problems the page reports are collected in `problems` */
async function open(options = {}) {
  const context = await browser.newContext({
    viewport: options.viewport ?? { width: 390, height: 800 },
    serviceWorkers: options.serviceWorkers ? "allow" : "block",
  });
  // nothing leaves the machine: analytics, Firebase and the online counter are cut off
  await context.route(
    (url) => !url.href.startsWith(base),
    (route) => route.abort(),
  );
  const page = await context.newPage();
  /** @type {string[]} */
  const problems = [];
  page.on("pageerror", (e) => problems.push("error: " + e.message));
  page.on("console", (m) => {
    // a blocked request is expected; a policy violation or a script error is not
    if (m.type() === "error" && !/net::ERR_FAILED|Failed to load resource/.test(m.text()))
      problems.push("console: " + m.text());
  });
  return { context, page, problems };
}

/** run a step; if it fails, keep a screenshot where CI can pick it up */
async function shot(page, name, step) {
  try {
    await step();
  } catch (e) {
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, name + ".png"), fullPage: true }).catch(() => {});
    throw e;
  }
}

/** home → Глаголы: the blocks of its first topic, three modes */
// the modes of a block: 0 Узнавание, 1 Карточки, 2 Выбор, 3 Написание
async function toBlocks(page) {
  await page.locator(".row2.pos").first().click();
  await page.locator(".stage").first().waitFor();
}
/** the card mode of the first block, answered "Знал" to the end */
async function playCards(page) {
  await page.locator(".stage > button").nth(1).click();
  for (let i = 0; i < 40; i++) {
    if (!(await page.getByRole("button", { name: "Показать ответ" }).count())) break;
    await page.getByRole("button", { name: "Показать ответ" }).click();
    await page.getByRole("button", { name: "Знал", exact: true }).click();
  }
}

test(
  "the app loads: the shell, the home screen, no errors, no policy violations",
  { timeout: 60000 },
  async () => {
    const { context, page, problems } = await open();
    await shot(page, "load", async () => {
      await page.goto(base);
      assert.match(await page.title(), /Wortzack/);
      assert.equal(await page.locator("html").getAttribute("lang"), "ru");
      await page.locator(".row2.pos").first().waitFor();
      assert.ok((await page.locator(".row2.pos").count()) >= 1, "the parts of speech are listed");
      assert.equal(await page.locator("#tab-stats").isVisible(), true);
      assert.deepEqual(problems, []);
    });
    await context.close();
  },
);

test(
  "a round can be played to the end: score, saved progress after a reload",
  { timeout: 90000 },
  async () => {
    const { context, page, problems } = await open();
    await shot(page, "round", async () => {
      await page.goto(base);
      await toBlocks(page);
      assert.equal(await page.locator(".dots").first().textContent(), "○○○", "nothing is done yet");
      await playCards(page);
      const score = (await page.locator(".score").textContent()) ?? "";
      assert.match(score, /^(\d+) из \1$/, "all answered 'Знал': " + score);
      assert.equal(await page.locator(".cap.good").textContent(), "Без ошибок");
      await page.locator(".acts button", { hasText: "К блокам" }).click();
      assert.equal(await page.locator(".dots").nth(1).textContent(), "●○○", "one pass of the cards");
      // the progress is in the browser: it is still there after a reload
      await page.reload();
      await toBlocks(page);
      assert.equal(await page.locator(".dots").nth(1).textContent(), "●○○", "after a reload");
      assert.deepEqual(problems, []);
    });
    await context.close();
  },
);

test("the other two modes: a choice is graded, a typed answer is checked", { timeout: 90000 }, async () => {
  const { context, page, problems } = await open();
  await shot(page, "modes", async () => {
    await page.goto(base);
    await toBlocks(page);
    // choice: any option is answered, the result shows, "Дальше" goes on
    await page.locator(".stage > button").nth(2).click();
    await page.locator(".opts button").first().click();
    await page.locator("#next").waitFor();
    assert.ok((await page.locator(".opts button:disabled").count()) > 0, "the options are locked");
    await page.locator("#next").click();
    await page.locator(".opts button").first().waitFor();
    await page.locator(".top .back").click();
    // spelling: "Не знаю" shows the right answer, then "Дальше"
    await page.locator(".stage > button").nth(3).click();
    await page.locator("#answer").fill("xx");
    await page.getByRole("button", { name: "Проверить" }).click();
    assert.match((await page.locator(".fb.bad").textContent()) ?? "", /Неверно/);
    await page.locator("#next").click();
    await page.locator("#answer").waitFor();
    assert.deepEqual(problems, []);
  });
  await context.close();
});

test("tapping a block brings its modes to the top of the screen", { timeout: 60000 }, async () => {
  const { context, page, problems } = await open({ viewport: { width: 390, height: 640 } });
  await shot(page, "modes-in-view", async () => {
    await page.goto(base);
    await toBlocks(page);
    const tiles = page.locator(".blocks button:not(.lockb)");
    await tiles.last().scrollIntoViewIfNeeded();
    await tiles.last().click();
    // the page scrolls smoothly: wait until it stops; the heading of the modes is right under the app bar
    // (56px), and the modes with it
    await page.waitForFunction(() => {
      const h = document.querySelector(".modes-h")?.getBoundingClientRect();
      const m = document.querySelector(".modes")?.getBoundingClientRect();
      return !!h && !!m && h.top >= 56 && h.top <= 90 && m.bottom <= innerHeight;
    });
    assert.deepEqual(problems, []);
  });
  await context.close();
});

test("the example button is as wide as the button above it", { timeout: 60000 }, async () => {
  const { context, page, problems } = await open();
  await shot(page, "widths", async () => {
    await page.addInitScript(() => localStorage.setItem("exbtn", "1"));
    await page.goto(base);
    await toBlocks(page);
    await page.locator(".stage > button").nth(2).click();
    await page.locator(".opts button").first().click();
    await page.locator("#next").waitFor();
    const next = await page.locator("#next").boundingBox();
    const example = await page.locator(".exfoot button").boundingBox();
    assert.ok(next && example, "both buttons are on the screen");
    assert.equal(Math.round(example.x), Math.round(next.x), "the same left edge");
    assert.equal(Math.round(example.width), Math.round(next.width), "the same width");
    assert.deepEqual(problems, []);
  });
  await context.close();
});

test(
  "answering a choice moves nothing: not the picture, the options or the buttons, not the scroll",
  { timeout: 90000 },
  async () => {
    // a short screen: the page scrolls, which is where the jump used to show
    for (const viewport of [
      { width: 390, height: 600 },
      { width: 390, height: 800 },
      { width: 654, height: 896 },
    ]) {
      const { context, page, problems } = await open({ viewport });
      await shot(page, "jump-" + viewport.height, async () => {
        await page.addInitScript(() => localStorage.setItem("exbtn", "1"));
        await page.goto(base);
        await toBlocks(page);
        await page.locator(".stage > button").nth(2).click();
        await page.locator(".opts button").first().waitFor();
        await page.evaluate(() => window.scrollTo(0, 40));
        const places = async () => {
          const out = [];
          for (const sel of [".pic", ".ru", ".opts", ".card > .acts", ".exfoot"]) {
            const box = await page.locator(sel).first().boundingBox();
            out.push([sel, box && [Math.round(box.x), Math.round(box.y), Math.round(box.height)]]);
          }
          out.push(["scrollY", await page.evaluate(() => Math.round(window.scrollY))]);
          return out;
        };
        const was = await places();
        await page.locator(".opts button").first().click();
        await page.locator("#next").waitFor();
        assert.deepEqual(await places(), was, "at " + viewport.height + "px high");
        assert.deepEqual(problems, []);
      });
      await context.close();
    }
  },
);

test("showing the answer of a card moves nothing", { timeout: 90000 }, async () => {
  for (const viewport of [
    { width: 390, height: 600 },
    { width: 390, height: 800 },
    { width: 654, height: 896 },
  ]) {
    const { context, page, problems } = await open({ viewport });
    await shot(page, "cards-jump-" + viewport.height, async () => {
      await page.addInitScript(() => localStorage.setItem("exbtn", "1"));
      await page.goto(base);
      await toBlocks(page);
      await page.locator(".stage > button").nth(1).click();
      await page.getByRole("button", { name: "Показать ответ" }).waitFor();
      const places = async () => {
        const out = [];
        for (const sel of [".pic", ".ru", ".card > .acts", ".exfoot"]) {
          const box = await page.locator(sel).first().boundingBox();
          out.push([sel, box && [Math.round(box.x), Math.round(box.y), Math.round(box.height)]]);
        }
        out.push(["scrollY", await page.evaluate(() => Math.round(window.scrollY))]);
        return out;
      };
      const was = await places();
      await page.getByRole("button", { name: "Показать ответ" }).click();
      await page.getByRole("button", { name: "Знал", exact: true }).waitFor();
      assert.deepEqual(await places(), was, "at " + viewport.height + "px high");
      assert.deepEqual(problems, []);
    });
    await context.close();
  }
});

test(
  "the picture and the word are centred in the card, whatever the length of the translation",
  { timeout: 120000 },
  async () => {
    // on a phone a translation takes from one to four lines; the group of the picture and the word stays
    // centred in the card, so the picture moves a little from word to word, the centre does not
    for (const viewport of [
      { width: 360, height: 640 },
      { width: 390, height: 800 },
    ]) {
      for (const mode of [0, 1]) {
        const { context, page, problems } = await open({ viewport });
        await shot(page, `centred-${viewport.width}-${mode}`, async () => {
          // a fixed shuffle, so the run is the same every time
          await page.addInitScript(() => {
            let a = 12345;
            Math.random = () => {
              a = (a + 0x6d2b79f5) | 0;
              let t = Math.imul(a ^ (a >>> 15), 1 | a);
              t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
              return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
            };
          });
          await page.goto(base);
          await toBlocks(page);
          await page
            .locator(".stage > button")
            .nth(mode + 1)
            .click();
          const offsets = [];
          const heights = new Set();
          for (let i = 0; i < 10; i++) {
            // the space above the picture minus the space under the word's group: the same for every word
            const offset = await page.evaluate(() => {
              const card = document.querySelector(".qrow")?.getBoundingClientRect();
              const pic = document.querySelector(".pic")?.getBoundingClientRect();
              const group = document.querySelector(".wgroup")?.getBoundingClientRect();
              return card && pic && group ? pic.top - card.top - (card.bottom - group.bottom) : 0;
            });
            const height = await page.evaluate(() =>
              Math.round(document.querySelector(".ru")?.getBoundingClientRect().height ?? 0),
            );
            offsets.push(offset);
            heights.add(height);
            if (mode === 0) {
              await page.getByRole("button", { name: "Показать ответ" }).click();
              await page.getByRole("button", { name: "Знал", exact: true }).click();
            } else {
              await page.locator(".opts button").first().click();
              await page.locator("#next").click();
            }
          }
          assert.ok(heights.size >= 2, "the words differ in length: " + [...heights]);
          assert.ok(
            Math.max(...offsets) - Math.min(...offsets) <= 1,
            "the group is off the centre: " + offsets,
          );
          assert.deepEqual(problems, []);
        });
        await context.close();
      }
    }
  },
);

test("after one visit the app works offline", { timeout: 120000 }, async () => {
  const { context, page, problems } = await open({ serviceWorkers: true });
  await shot(page, "offline", async () => {
    await page.goto(base);
    // the worker is installed, has taken the page over, and the files are in its cache
    // (functions, not strings: the page's policy forbids eval, and a string would be one)
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null, undefined, {
      timeout: 30000,
    });
    await page.waitForFunction(
      async () => {
        let n = 0;
        for (const name of await caches.keys()) n += (await (await caches.open(name)).keys()).length;
        return n > 30;
      },
      undefined,
      { timeout: 30000 },
    );
    // a round in progress, so the recordings of its words are fetched and kept
    await toBlocks(page);
    await page.locator(".stage > button").nth(1).click();
    await page.getByRole("button", { name: "Показать ответ" }).waitFor();
    await page.waitForFunction(
      async () => (await (await caches.open("wortzack-audio-v1")).keys()).length > 0,
      undefined,
      { timeout: 30000 },
    );

    // one answer, so there is a round to come back to (a round with none is not kept)
    await page.getByRole("button", { name: "Показать ответ" }).click();
    await page.getByRole("button", { name: "Знал", exact: true }).click();

    await context.setOffline(true);
    await page.reload();
    await page.locator(".row2.pos").first().waitFor();
    // and it still works: the round is there to be carried on
    await toBlocks(page);
    await page.getByRole("button", { name: "Продолжить" }).first().click();
    await page.getByRole("button", { name: "Показать ответ" }).click();
    await page.getByRole("button", { name: "Знал", exact: true }).click();
    assert.deepEqual(problems, []);
  });
  await context.close();
});
