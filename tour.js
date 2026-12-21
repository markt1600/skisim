import { buildNetwork } from "./planner";
import { choices as runs, distance } from "./routes";
import { lifts, rideRoute } from "./lifts";
import { bareEarth, imagery } from "./mountain";
const $ = (id) => document.getElementById(id);
const paints = {
  ski: "#52e7ff",
  lift: "#ffd06e",
  link: "#ecf4f7",
  gap: "#ff8e80",
};
const kind = (l) => (l.selected ? "ski" : l.route.line ? "lift" : "link");
const label = (l) => (l.selected ? "Run" : l.route.line ? "Lift" : "Connector");
export function trace(leg) {
  if (leg.path) return leg.path;
  const { route, from, to } = leg;
  const points = [];
  for (let d = from; d < to; d += route.line ? to - from : 15)
    points.push(route.at(d));
  points.push(route.at(to));
  return (leg.path = points);
}
function draw(legs, active) {
  const canvas = $("tripMap"),
    ctx = canvas.getContext("2d"),
    w = canvas.width,
    h = canvas.height;
  let x0 = Infinity,
    z0 = Infinity,
    x1 = -Infinity,
    z1 = -Infinity;
  for (const leg of legs)
    for (const { x, z } of trace(leg)) {
      x0 = Math.min(x0, x);
      z0 = Math.min(z0, z);
      x1 = Math.max(x1, x);
      z1 = Math.max(z1, z);
    }
  const scale = Math.min(
    (w - 116) / Math.max(100, x1 - x0),
    (h - 108) / Math.max(100, z1 - z0),
  );
  const X = (x) => w / 2 + (x - (x0 + x1) * 0.5) * scale,
    Z = (z) => h / 2 + (z - (z0 + z1) * 0.5) * scale;
  ctx.fillStyle = "#13283b";
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 0.68;
  ctx.drawImage(imagery[0], X(-8005), Z(-8005), 16010 * scale, 16010 * scale);
  ctx.globalAlpha = 1;
  ctx.lineJoin = ctx.lineCap = "round";
  function path(points, c, width, dash = []) {
    ctx.beginPath();
    ctx.setLineDash(dash);
    for (const { x, z } of points) ctx.lineTo(X(x), Z(z));
    ctx.strokeStyle = c;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  for (const r of runs)
    path(
      r.p.map(([x, z]) => ({ x, z })),
      "#e2ebfa44",
      1.6,
    );
  for (let i = 0; i < legs.length; i++) {
    const l = legs[i],
      pts = trace(l);
    if (i && l.offset > 1)
      path(
        [trace(legs[i - 1]).at(-1), pts[0]],
        l.missing ? paints.gap : paints.link,
        5,
        [6, 8],
      );
    const width = l.selected ? 9 : 6;
    path(pts, "#06182be0", width + 5);
    path(pts, paints[kind(l)], width, l.route.line ? [13, 9] : []);
  }
  if (active >= 0) path(trace(legs[active]), "#96ffaf", 5);
  ctx.setLineDash([]);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "bold 23px Arial";
  const finish = trace(legs.at(-1)).at(-1);
  ctx.beginPath();
  ctx.arc(X(finish.x), Z(finish.z), 10, 0, 2 * Math.PI);
  ctx.strokeStyle = "#092441";
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.fillStyle = "white";
  ctx.fill();
  const pins = [[X(finish.x), Z(finish.z)]];
  let num = 0;
  for (const l of legs)
    if (l.selected) {
      const p = trace(l)[0],
        x = X(p.x),
        z = Z(p.z);
      let a = x,
        b = z;
      for (
        let i = 0;
        i < 150 && pins.some(([u, v]) => Math.hypot(a - u, b - v) < 43);
        i++
      ) {
        a = Math.max(
          22,
          Math.min(w - 22, x + Math.cos(i * 2.4) * 15 * Math.sqrt(i + 1)),
        );
        b = Math.max(
          22,
          Math.min(h - 22, z + Math.sin(i * 2.4) * 15 * Math.sqrt(i + 1)),
        );
      }
      pins.push([a, b]);
      ctx.beginPath();
      ctx.moveTo(x, z);
      ctx.lineTo(a, b);
      ctx.strokeStyle = "#092441";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(a, b, 20, 0, Math.PI * 2);
      ctx.fillStyle = "#092441";
      ctx.fill();
      ctx.strokeStyle = paints.ski;
      ctx.stroke();
      ctx.fillStyle = "white";
      ctx.fillText(++num, a, b + 1);
    }
  ctx.fillStyle = "#fff";
  ctx.fillText("N ↑", w - 48, 28);
}
export function createTour(dialog, picker, launch) {
  const selection = new Set();
  let planner,
    legs = [],
    index = -1;
  const active = () => legs[index];
  function update() {
    $("trip").hidden = !active();
    if (active())
      $("trip").textContent =
        "Itinerary  ·  " + (index + 1) + " / " + legs.length + "   ›";
  }
  function go(i, carry = false) {
    index = i;
    update();
    launch(active(), carry);
  }
  function cancel() {
    index = -1;
    legs = [];
    update();
  }
  function preview(plan, live = false) {
    const total = plan.reduce(
      (m, l) => m + (l.route.line ? 0 : l.to - l.from),
      0,
    );
    const rides = plan.filter((l) => l.route.line).length,
      gaps = plan.filter((l) => l.missing).length;
    dialog(`<h2>${live ? "Your itinerary" : "Route preview"}</h2>
   <div class="tripStats">${distance(total)} skiing &nbsp; · &nbsp; ${rides} lift${rides === 1 ? "" : "s"} &nbsp; · &nbsp; ${plan.filter((l) => l.selected).length} descents</div>
   <canvas id="tripMap" width="960" height="490" aria-label="Ordered route on winter satellite imagery"></canvas>
   <div class="legend"><span>Run</span><span>Connector</span><span>Lift</span>${gaps ? "<span>Gap</span>" : ""}</div>
   <div id="steps"></div>
   <p class="tripNote">${gaps ? gaps + " unmapped transfer" + (gaps > 1 ? "s" : "") + " · Playback pauses at each gap. " : ""}Short joins and station walks are instant. Simulation only.</p>
   <div class="tripActions"><button id="editTrip">Edit runs</button><button class="primary" id="startTrip">${live ? "Resume" : "Ski route"}</button></div>
   ${live ? '<div class="tripActions"><button id="endTrip">End itinerary</button><button id="skipTrip">Next leg →</button></div>' : ""}`);
    draw(plan, live ? index : -1);
    let num = 0;
    plan.forEach((l, i) => {
      const p = document.createElement("div"),
        el = document.createElement("div");
      if (l.missing || l.offset > 15) {
        p.className = l.missing ? "gap" : "walk";
        p.textContent =
          (l.missing ? "Unmapped transfer · " : "Short transfer · ") +
          distance(l.offset);
        $("steps").append(p);
      }
      el.className = "leg " + kind(l) + (live && index === i ? " current" : "");
      const badge = document.createElement("b");
      badge.textContent = l.selected ? ++num : l.route.line ? "↑" : "↳";
      const name = document.createElement("span");
      name.textContent = l.route.name;
      const meta = document.createElement("em");
      meta.textContent = [
        label(l),
        l.route.m,
        l.route.near
          ? "Nearby substitute"
          : l.route.approx
            ? "Estimated"
            : null,
        l.selected && (l.from > 0 || l.to < l.route.len)
          ? "Shared junction"
          : null,
        l.covered.length
          ? "Includes " + l.covered.map((r) => r.name).join(", ")
          : null,
        live && i === index ? "Now" : null,
      ]
        .filter(Boolean)
        .join(" · ");
      name.append(meta);
      el.append(badge, name, distance(l.to - l.from));
      $("steps").append(el);
    });
    if (live) {
      $("endTrip").onclick = () => {
        cancel();
        $("panel").close();
      };
      $("skipTrip").disabled = index === legs.length - 1;
      $("skipTrip").onclick = () => go(index + 1);
      const row = $("steps").querySelector(".current");
      $("steps").scrollTop = row.offsetTop - $("steps").offsetTop;
    }
    $("editTrip").onclick = () => picker("all", true);
    $("startTrip").onclick = () => {
      if (live) $("panel").close();
      else {
        legs = plan;
        go(0);
      }
    };
  }
  function controls() {
    const box = $("chosen");
    box.replaceChildren();
    for (const r of selection) {
      let b = document.createElement("button");
      b.textContent =
        r.name + (r.name === "Expressway" ? " · " + r.m : "") + "  ×";
      b.onclick = () => toggle(r);
      box.append(b);
    }
    $("buildTrip").disabled = !selection.size;
    $("buildTrip").textContent =
      "Map route  ·  " + selection.size + " selected";
    $("clearTrip").disabled = !selection.size;
    for (let b of document.querySelectorAll("#list [data-run]"))
      b.setAttribute("aria-pressed", selection.has(runs[b.dataset.run]));
  }
  function toggle(r) {
    if (selection.has(r)) selection.delete(r);
    else selection.add(r);
    controls();
  }
  function setup() {
    controls();
    $("clearTrip").onclick = () => {
      selection.clear();
      controls();
    };
    $("buildTrip").onclick = () => {
      planner ??= buildNetwork(
        runs,
        lifts.flatMap((l) =>
          l.peak
            ? [rideRoute(l, false), rideRoute(l, true)]
            : [rideRoute(l, false)],
        ),
        bareEarth,
      );
      preview(planner([...selection]));
    };
  }
  $("trip").onclick = () => preview(legs, true);
  function next() {
    if (!active()) return false;
    if (index === legs.length - 1) {
      const finished = legs;
      cancel();
      dialog(
        "<h2>Route complete</h2><p>You finished all " +
          finished.length +
          ' legs.</p><button class="primary" id="repeatTrip">Ski again</button><button class="row" id="anotherTrip">Plan another route</button>',
      );
      $("repeatTrip").onclick = () => {
        legs = finished;
        go(0);
      };
      $("anotherTrip").onclick = () => picker("all", true);
    } else if (legs[index + 1].missing) {
      dialog(
        '<h2>Gap in the trail map</h2><p>No connected route was found to the next start.</p><button class="primary" id="transfer"></button><button class="row" id="stopTrip">End itinerary</button>',
      );
      $("transfer").textContent =
        "Move to " +
        legs[index + 1].route.name +
        " · " +
        distance(legs[index + 1].offset);
      $("transfer").onclick = () => go(index + 1);
      $("stopTrip").onclick = () => {
        cancel();
        $("panel").close();
      };
    } else go(index + 1, true);
    return true;
  }
  return {
    active,
    selection,
    setup,
    toggle,
    controls,
    next,
    cancel,
    restart: () => go(index),
    all: () => legs,
  };
}
