"use strict";
// A round's recordings are fetched when it starts, so the service worker keeps them for offline.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { loadApp } = require("./helpers/app.js");

async function startBlock(nav) {
  const app = await loadApp();
  const s = app.scope;
  globalThis.window.navigator = nav;
  const fetched = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, ...rest) => {
    fetched.push(String(url));
    return String(url).startsWith("audio/") ? { ok: true, status: 200 } : realFetch(url, ...rest);
  };
  s.go("inf");
  s.start("inf", s.blockItems("inf", 0, "cards"), "cards", 0);
  await new Promise((r) => setTimeout(r, 0));
  return { s, audio: fetched.filter((u) => u.startsWith("audio/")) };
}

test("a round that starts fetches the four recordings of each of its words, in both voices", async () => {
  const { s, audio } = await startBlock({ serviceWorker: { controller: {} }, onLine: true });
  const words = s.round.list.map((v) => s.audioName(v.de));
  assert.equal(words.length, 10);
  assert.equal(audio.length, 80);
  for (const w of words)
    for (const voice of ["", "kerstin/"])
      for (const dir of ["", "slow/", "ex/", "ex/slow/"])
        assert.ok(audio.includes(`audio/${voice}${dir}${w}.mp3`), `${voice}${dir}${w}`);
});

test("nothing is fetched without a worker to keep it, offline or with data saving on", async () => {
  for (const nav of [
    {},
    { serviceWorker: { controller: null } },
    { serviceWorker: { controller: {} }, onLine: false },
    { serviceWorker: { controller: {} }, onLine: true, connection: { saveData: true } },
  ]) {
    const { audio } = await startBlock(nav);
    assert.deepEqual(audio, [], JSON.stringify(nav));
  }
});
