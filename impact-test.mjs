import assert from "node:assert/strict";
import { Grid, contactTime } from "./collisions.js";
const p = (x, z = 0) => ({ x, z });
const grid = new Grid();
grid.add("House", [p(-1, -3), p(1, -3), p(1, 3), p(-1, 3)]);
assert.equal(grid.hit(p(0)).kind, "House");
assert.equal(grid.hit(p(-5, 4), p(5, 4)), null);
assert(Math.abs(grid.hit(p(-5), p(5), 0.5).t - 0.35) < 1e-8);
grid.add("Rail", [p(-12, -2), p(-12, 2)], 0.05);
assert.equal(grid.hit(p(-15), p(2)).kind, "Rail");
assert.equal(grid.hit(p(-12, 2.2)).kind, "Rail");
grid.clear();
grid.add("Tree", [p(0)], 0.25);
assert.equal(grid.hit(p(-20), p(20)).kind, "Tree");
assert(Math.abs(contactTime(p(-2), p(2), p(2), p(-2), 0.8) - 0.4) < 1e-9);
assert.equal(contactTime(p(0), p(5), p(1), p(6), 0.8), Infinity);

// Test-only instrumentation in the browser response. Production has no
// controls to edit skier state, insert test obstacles or bypass physics.
export async function impactTest(browser, url) {
  const page = await browser.newPage();
  try {
    for (const [file, code] of [
      [
        "traffic",
        "window.testCrowd=()=>people;window.fallenPose=()=>Math.abs(base.instanceMatrix.array[5]);",
      ],
      [
        "main",
        `window.testCrash=(kind)=>{
   start(runs.find(r=>r.name==="Merlin"));
   seek(100);mode(false);speed=14;paused=true;
   const people=window.testCrowd();
   const skier=people[0];
   skier.travel=100;skier.turn=0;skier.phase=0;
   const initial=pos.clone();
   if(kind==="person"){
     skier.side=1;pos.addScaledVector(V(-dir.z,0,dir.x),Math.min(r.width(100)*.55,6.5));
   }else{
     crowded=false;
     const side=V(-dir.z,0,dir.x);
     const front=pos.clone().addScaledVector(dir,.62);
     world.add("Building",[front.clone().addScaledVector(side,4),front.clone().addScaledVector(side,-4)]);
   }
   step(.025);
   const result={fall,other:skier.down,stop:speed,travel:initial.distanceTo(pos),notice:$("notice").textContent};
   for(let n=0;n<24;n++)step(.025);
   traffic(r,pos,d,crowded);
   result.downDuring=skier.down;result.upright=window.fallenPose();
   for(let n=0;n<62;n++)step(.025);
   result.recovered=fall===0&&skier.down===0&&!obstacle(pos)&&speed>0;
   return result;
 };`,
      ],
    ]) {
      await page.route("**/" + file + ".js*", async (route) => {
        const response = await route.fetch();
        await route.fulfill({
          response,
          body: (await response.text()) + "\n" + code,
        });
      });
    }
    await page.goto(url);
    await page.waitForFunction(() => window.testCrash && window.testCrowd);
    const pair = await page.evaluate(() => window.testCrash("person"));
    assert(
      pair.fall > 0 &&
        pair.other > 0 &&
        pair.downDuring > 0 &&
        pair.upright < 0.25 &&
        pair.stop === 0 &&
        pair.recovered,
      JSON.stringify(pair),
    );
    const wall = await page.evaluate(() => window.testCrash("wall"));
    assert(
      wall.fall > 0 &&
        wall.stop === 0 &&
        wall.travel < 0.2 &&
        wall.recovered &&
        wall.notice.includes("Building"),
      JSON.stringify(wall),
    );
    console.log("Two-skier fall, solid impact and recovery checks passed");
  } finally {
    await page.close();
  }
}
