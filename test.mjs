import "./ability-test.mjs";
import { tourTest } from "./tour-test.mjs";
import { chromium } from "playwright";
import { impactTest } from "./impact-test.mjs";
import { createServer } from "vite";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const recordings = JSON.parse(readFileSync("public/footage.json", "utf8"));
const buildings = JSON.parse(readFileSync("public/buildings.json", "utf8"));
const fitted = JSON.parse(readFileSync("public/roof-meshes.json", "utf8"));
for (const [id, [height, xyz, faces, edges]] of Object.entries(fitted)) {
  assert(
    buildings[id] &&
      height >= 3 &&
      xyz.length % 3 === 0 &&
      faces.length % 3 === 0 &&
      edges.length % 2 === 0,
  );
  assert(xyz.every(Number.isFinite));
  assert(
    [...faces, ...edges].every(
      (i) => Number.isInteger(i) && i >= 0 && i < xyz.length / 3,
    ),
  );
}
const vision = JSON.parse(readFileSync("public/vision.json", "utf8"));
const ids = new Set(recordings.flatMap((r) => r.clips.map((c) => c.id)));
assert.deepEqual(new Set(Object.keys(vision)), ids);
for (const v of Object.values(vision)) {
  assert(v.frames > 0 && v.usable <= v.frames);
  for (const t of Object.values(v.cues)) assert(t >= 0 && t <= v.seconds);
}
const records = JSON.parse(readFileSync("public/corridors.json", "utf8"));
const trails = JSON.parse(readFileSync("public/runs.json", "utf8"));
assert.equal(Object.keys(records).length, 297);
for (const [i, r] of trails.entries()) {
  const item = records[r.m + "/" + r.name];
  const clips = recordings[i];
  assert(item && clips.name === r.name && clips.mountain === r.m);
  assert.equal(
    item.evidence === "Terrain only",
    clips.clips.length === 0,
    r.name,
  );
  assert.equal(item.refs.length > 0, !!item.observation);
  for (const [id, ...times] of item.refs) {
    assert(clips.clips.some((c) => c.id === id));
    for (const t of times)
      assert(t >= 0 && t <= vision[id].seconds, r.name + " " + id);
  }
  assert(
    r.w.every((w) => w >= 2 && w <= 27),
    r.name,
  );
  assert(
    r.section.length === r.w.length * 2 && r.section.every(Number.isFinite),
    r.name,
  );
  assert(item.pitch[1] >= item.pitch[0] && item.pitch[1] < 75, r.name);
  const length = r.p
    .slice(1)
    .reduce((s, [x, z], i) => s + Math.hypot(x - r.p[i][0], z - r.p[i][1]), 0);
  assert.equal(r.w.length, 1 + Math.ceil(length / 10), r.name);
}
for (const [a, b] of [
  ["Dave Murray Downhill Upper", "Dave Murray Downhill Lower"],
  ["Greenline Mid", "Greenline Lower"],
  ["Cruiser Upper", "Cruiser Lower"],
  ["Franz's Upper", "Franz's Mid"],
  ["Franz's Mid", "Franz's Lower"],
]) {
  const path = (name) => trails.find((r) => r.name === name).p;
  assert.deepEqual(path(a).at(-1), path(b)[0]);
}
const server = await createServer({
  server: { host: "127.0.0.1", port: 5199 },
});
await server.listen();
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || undefined,
  args: ["--enable-unsafe-swiftshader"],
});
const errors = [];
async function page(options = {}) {
  const p = await browser.newPage(options);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await p.goto(server.resolvedUrls.local[0]);
  await p.waitForFunction(
    () => document.getElementById("speed").textContent !== "0",
  );
  return p;
}
try {
  await tourTest(browser, server.resolvedUrls.local[0]);
  await impactTest(browser, server.resolvedUrls.local[0]);
  let p = await page();
  const detail = await p.evaluate(async () => {
    const { scene } = await import("/mountain.js");
    const { faces, legs, trunk } = await import("/scans.js");
    const walls = scene.getObjectByName("Mapped facades").geometry.attributes;
    const points =
      scene.getObjectByName("Mountain surface").geometry.attributes.position;
    const mid = (points.count - 1) / 2;
    return {
      spacing: points.getX(mid + 1) - points.getX(mid),
      buildings: new Set(walls.facade.array).size,
      matching: walls.position.count === walls.facade.count,
      scans: [...faces, trunk, ...legs.flatMap((l) => [l.shin, l.thigh])].every(
        (g) =>
          g.attributes.position.count > 500 &&
          g.attributes.position.array.every(Number.isFinite) &&
          g.index.array.every((i) => i < g.attributes.position.count),
      ),
    };
  });
  assert(
    detail.scans &&
      detail.matching &&
      detail.buildings >= 864 &&
      detail.spacing === 0.25,
  );
  console.log("Rendered detail", detail);
  const motionReport = await p.evaluate(async () => {
    let { advance, createMotion, glide } = await import("/dynamics.js"),
      { V, surfaceFor, H } = await import("/mountain.js"),
      { runs } = await import("/routes.js");
    let tests = [];
    for (let [label, depth, tuck, brake, edge] of [
      ["coast", 0, 0, 0, 0],
      ["powder", 1, 0, 0, 0],
      ["brake", 0, 0, 1, 0],
      ["tuck", 0, 1, 0, 0],
      ["hold", 0, 0, 0, 1],
    ]) {
      let state = createMotion(V(0, 0, -1)),
        speed = 13,
        result = [];
      for (let i = 1; i <= 240; i++) {
        speed = glide(state, V(), speed, { edge, tuck, brake }, 1 / 60, depth, {
          gx: 0,
          gz: 0.27,
        }).speed;
        if ([6, 60, 240].includes(i))
          result.push(
            [speed, state.yaw, state.roll, state.skid].map(
              (a) => +a.toFixed(2),
            ),
          );
      }
      tests.push([label, result]);
    }
    const crest = createMotion(V(0, 0, -1));
    const neutral = { edge: 0, brake: 0, tuck: 0 };
    let air = 0,
      landing = 0;
    for (let i = 0; i < 100; i++) {
      glide(crest, V(), 16, neutral, 0.02, 0, {
        gx: 0,
        gz: 0,
        curvature: i < 5 ? -0.11 : 0,
      });
      air = Math.max(air, crest.air);
      landing = Math.max(landing, crest.landing);
    }
    if (!(air > 0.05 && air < 1.8 && landing > 0.2 && crest.air === 0))
      throw Error("Crest and landing");
    const angles = [0, 1].map((ice) => {
      const m = createMotion(V(0, 0, -1));
      for (let i = 0; i < 60; i++)
        glide(m, V(), 17, { ...neutral, edge: 1 }, 1 / 60, 0, {
          gx: 0,
          gz: 0,
          ice,
        });
      return m.yaw;
    });
    if (!(angles[1] < angles[0] * 0.7)) throw Error("Edge grip on ice");
    const saddle = runs.find((r) => r.name === "The Saddle");
    if (
      !(
        saddle.width(40) <= 7 &&
        saddle.width(100) > saddle.width(40) &&
        saddle.width(400) >= 17
      )
    )
      throw Error("The Saddle must open below the lip");
    for (let d = 1; d < saddle.len; d++)
      if (Math.abs(saddle.width(d) - saddle.width(d - 1)) > 0.15)
        throw Error("Discontinuous Saddle width");
    let descents = [];
    for (let name of [
      "Peak to Creek Lower",
      "The Saddle",
      "Pony Trail Upper",
      "Cloud Nine Upper",
      "Mountain Star",
      "Burnt Stew Trail Upper",
      "Jersey Cream Upper",
      "Sunset Boulevard",
      "Bark Sandwich",
      "Pakalolo",
      "Southside Green",
    ]) {
      let r = runs.find((r) => r.name === name);
      surfaceFor(r);
      let d = 0,
        pos = r.at(0),
        speed = 5,
        state = createMotion(r.dir(0)),
        i = 0,
        fast = 0,
        turns = 0,
        old = 0,
        jump = 0,
        jolt = 0,
        guard = 0;
      while (d < r.len - 0.2 && i < 36000) {
        let last = pos.clone(),
          yaw = state.yaw;
        ({ d, pos, speed } = advance(
          state,
          r,
          pos,
          d,
          speed,
          true,
          {},
          0.025,
          1,
        ));
        if (state.roll * old < 0) turns++;
        old = state.roll;
        fast = Math.max(fast, speed);
        jump = Math.max(jump, pos.distanceTo(last));
        jolt = Math.max(jolt, Math.abs(state.yaw - yaw));
        i++;
      }
      descents.push([
        name,
        r.len | 0,
        (i * 0.025) | 0,
        fast.toFixed(1),
        turns,
        jump.toFixed(2),
        jolt.toFixed(2),
      ]);
    }
    const bank = runs.find((r) => r.name === "Sunset Boulevard");
    surfaceFor(bank);
    const q = bank.at(bank.len * 0.29),
      heading = bank.dir(bank.len * 0.29);
    const sideHeight = () =>
      Math.abs(
        H(q.x - 3 * heading.z, q.z + 3 * heading.x) -
          H(q.x + 3 * heading.z, q.z - 3 * heading.x),
      );
    const crossSlope = sideHeight();
    surfaceFor(runs.find((r) => r.name === "Peak to Creek Lower"));
    if (!(crossSlope < sideHeight() * 0.42))
      throw Error("Traverse bench did not reduce the cross-slope");
    return { tests, descents };
  });
  const [coast, powder, brake, tuck, hold] = motionReport.tests.map(
    (x) => x[1],
  );
  assert(
    tuck[2][0] > coast[2][0] && coast[2][0] > powder[2][0] && brake[2][0] === 0,
  );
  assert(
    hold[0][2] > 0 && hold[0][2] < 0.6 && hold[1][1] > 0.25 && hold[1][3] > 0.1,
  );
  for (const [name, , seconds, , turns] of motionReport.descents)
    assert(seconds < 900 && turns > 1, name);
  console.log(
    "Motion checks passed",
    motionReport.descents.length,
    "Auto descents",
  );
  await p.click("#settings");
  await p.click("#footage");
  await p.fill("#find", "Mountain Star");
  await p.waitForSelector('#footList a[href*="G3DauznGXa4"]');
  assert.equal(await p.locator("#footList details a").count(), 35);
  await p.locator("#footList details summary").last().click();
  await p.waitForSelector('#footList details a[href*="G3DauznGXa4&t=197s"]');
  await p.fill("#find", "The Saddle");
  await p.waitForSelector("#footList p");
  assert.match(
    await p.locator("#footList p").first().innerText(),
    /Modelled width 12/,
  );
  await p.fill("#find", "Sunset Boulevard");
  assert((await p.locator("#footList .sample a").count()) >= 6);
  await p.fill("#find", "Crabapple Lower");
  assert.equal(await p.locator("#footList .sample:not(.analysis)").count(), 1);
  assert.equal(await p.locator("#footList .analysis").count(), 1);
  await p.click(".close");

  let report = await p.evaluate(async () => {
    const { runs } = await import("/routes.js"),
      { lifts } = await import("/lifts.js"),
      { H } = await import("/mountain.js");
    let bad = [],
      gaps = [],
      height;
    for (let r of runs) {
      if (
        !r.style.type ||
        r.style.type === "default" ||
        !Number.isFinite(r.style.pace)
      )
        bad.push(r.name);
      for (let d = 0; d <= r.len; d += 3) {
        let q = r.at(d),
          v = r.dir(d);
        if (
          !Number.isFinite(q.y) ||
          v.length() < 0.9 ||
          !Number.isFinite(r.width(d)) ||
          (r.style.local &&
            !(r.style.local(d, 0) > 0 && r.style.local(d, 1) > 0))
        ) {
          bad.push(r.name);
          break;
        }
      }
    }
    for (let l of lifts) {
      let m = 1e6,
        hi = 0;
      for (let side of [1, -1])
        for (let d = 0; d < l.len; d += 2) {
          let q = l.at(d, side),
            c = q.y - H(q.x, q.z);
          m = Math.min(m, c);
          hi = Math.max(hi, c);
        }
      if (m < 3.8) gaps.push([l.name, m]);
      if (l.peak) height = hi;
    }
    return { bad, gaps, height, lifts: lifts.length, runs: runs.length };
  });
  console.log(report);
  assert.equal(report.runs, 297);
  assert.deepEqual(report.bad, []);
  assert.deepEqual(report.gaps, []);
  await p.click("#audio");
  await p.click("#manual");
  await p.keyboard.down("ArrowLeft");
  await p.waitForTimeout(300);
  await p.keyboard.up("ArrowLeft");
  await p.click("#auto");
  await p.click("#settings");
  await p.selectOption("#snow", "1");
  await p.click(".close");
  const choose = async (name, i = 0) => {
    await p.click("#route");
    await p.fill("#find", name);
    await p.locator(".row").nth(i).click();
  };
  const seek = async (n) =>
    p.locator("#scrub").evaluate((el, value) => {
      el.value = value;
      el.dispatchEvent(new Event("input"));
    }, n);
  await choose("Mountain Star · Ski-in");
  const inbound = await p.evaluate(async () => {
    const { star, skiHome: h } = await import("/routes.js");
    const { scene } = await import("/mountain.js");
    const sign = scene.getObjectByName("Residential Access");
    const [side, station] = h.surface(sign.position.x, sign.position.z);
    return {
      gap: h.at(h.len).distanceTo(star.at(0)),
      side,
      delta: station - h.turn,
      narrow: h.width(h.cut + 25),
      wide: h.width(h.turn - 80),
    };
  });
  assert(
    inbound.gap < 0.01 &&
      inbound.side > 2 &&
      Math.abs(inbound.delta - 10) < 2 &&
      inbound.narrow < 1.6 &&
      inbound.wide > 4,
  );
  await seek(999);
  await p.waitForSelector("#next");
  await p.locator("#next button").first().click();
  assert.equal(await p.locator("#title").innerText(), "Mountain Star");
  const access = await p.evaluate(async () => {
    const { star } = await import("/routes.js");
    const { scene, onRoad } = await import("/mountain.js");
    const sign = scene.getObjectByName("Mountain Access");
    const view = star
      .at(star.entry - 4)
      .sub(sign.position)
      .setY(0)
      .normalize();
    const facing = view.dot(sign.getWorldDirection(view.clone()));
    const [side, station] = star.surface(sign.position.x, sign.position.z);
    const skiStart = star.at(star.walk);
    return {
      facing,
      side,
      station,
      walk: star.walk,
      paved: onRoad(skiStart.x, skiStart.z),
    };
  });
  assert(
    access.facing > 0.45 &&
      access.side > 1 &&
      access.station < access.walk &&
      !access.paved,
  );
  await seek(201);
  await p.waitForFunction(() =>
    document.querySelector("#detail").innerText.includes("turnaround"),
  );
  await seek(231);
  await p.waitForFunction(() =>
    document.querySelector("#detail").innerText.includes("hydrant"),
  );
  await seek(270);
  await p.waitForFunction(() =>
    document.querySelector("#detail").innerText.includes("Ski-out"),
  );
  await seek(999);
  await p.waitForSelector("#next");
  await p.locator("#next button").first().click();
  await choose("Peak 2 Peak", 1);
  await seek(500);
  await p.mouse.move(530, 340);
  await p.mouse.down();
  await p.mouse.move(980, 360);
  await p.mouse.up();
  await p.click("#map");
  await p.selectOption("#season", { index: 2 });
  await p.click(".close");
  await p.close();
  p = await page({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  await p.tap("#manual");
  await p.waitForSelector("#touch");
  await p.tap("[data-key=ArrowRight]");
  for (let [width, height] of [
    [390, 844],
    [844, 390],
  ]) {
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(450);
    assert(
      await p.evaluate(() =>
        [
          ...document.querySelectorAll("#touch button,#manual,#auto,#route"),
        ].every((b) => {
          let r = b.getBoundingClientRect();
          return (
            r.width &&
            r.x >= 0 &&
            r.y >= 0 &&
            r.right <= innerWidth &&
            r.bottom <= innerHeight
          );
        }),
      ),
    );
    if (process.env.SHOTS)
      await p.screenshot({
        path: process.env.SHOTS + "/touch" + width + ".jpg",
      });
  }
  await p.tap("#auto");
  await p.tap("#route");
  await p.fill("#find", "Cloud Nine");
  await p.locator(".row").first().tap();
  assert.deepEqual(errors, []);
  console.log("Desktop and mobile smoke checks passed");
} finally {
  await browser.close();
  await server.close();
}
