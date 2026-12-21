import assert from "node:assert/strict";
export async function tourTest(browser, url) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  try {
    await page.route("**/main.js*", async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        body:
          (await response.text()) +
          `
window.advanceLeg=()=>{seek(end()-.14);step(.025);return r.name};
window.legNames=()=>tour.all().map(l=>l.route.name);
`,
      });
    });
    await page.goto(url);
    await page.waitForFunction(() => window.advanceLeg);
    const results = await page.evaluate(async () => {
      const { buildNetwork } = await import("/planner.js"),
        { runs } = await import("/routes.js"),
        { lifts, rideRoute } = await import("/lifts.js"),
        { bareEarth } = await import("/mountain.js");
      const plan = buildNetwork(
        runs,
        lifts.flatMap((l) =>
          l.peak
            ? [rideRoute(l, false), rideRoute(l, true)]
            : [rideRoute(l, false)],
        ),
        bareEarth,
      );
      const check = (...names) =>
        plan(names.map((name) => runs.find((r) => r.name === name))).map(
          (l) => [l.route.name, l.missing, l.covered.length],
        );
      return [
        check("Peak to Creek Lower", "Peak to Creek", "Peak to Creek Upper"),
        check("Adagio Lower", "Adagio Upper", "Adagio Mid"),
        check("The Saddle", "Pakalolo"),
      ];
    });
    assert.deepEqual(results[0], [["Peak to Creek", false, 2]]);
    assert.deepEqual(
      results[1].map((l) => l[0]),
      ["Adagio Upper", "Adagio Mid", "Adagio Lower"],
    );
    assert(results[2].some((l) => l[0].includes("Peak 2 Peak")));
    assert(!results.flat().some((l) => l[1]));
    await page.click("#route");
    await page.click("#multiple");
    for (const name of ["Peak to Creek Lower", "Peak to Creek Upper"]) {
      await page.fill("#find", name);
      await page.locator("#list button").first().click();
    }
    await page.click("#buildTrip");
    await page.click("#startTrip");
    assert.deepEqual(await page.evaluate(() => window.legNames()), [
      "Peak to Creek Upper",
      "Peak to Creek Lower",
    ]);
    assert.equal(
      await page.evaluate(() => window.advanceLeg()),
      "Peak to Creek Lower",
    );
    await page.click("#trip");
    await page.click("#startTrip");
    await page.evaluate(() => window.advanceLeg());
    await page.click("#repeatTrip");
    await page.click("#trip");
    await page.click("#skipTrip");
    await page.click("#trip");
    await page.click("#endTrip");
    assert.deepEqual(await page.evaluate(() => window.legNames()), []);
    console.log(
      "Mobile route planning, linked descents, overlap, cross-mountain lifts and replay passed",
    );
  } finally {
    await page.close();
  }
}
