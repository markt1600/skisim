import { createTour, trace } from "./tour";
import { world, obstacle, trunks } from "./collisions.js";
import { landmarks } from "./landmarks";
import { advance, createMotion } from "./dynamics";
let motion, plan;
import {
  mobile,
  compact,
  surfaceFor,
  H,
  V,
  clamp,
  mix,
  camera,
  render,
  imagery,
  uniforms,
  roofs,
  gap,
} from "./mountain";
import { chapters } from "./star-chapters";
import { choices as runs, skiHome, star, distance, nearest } from "./routes";
import { moveLifts, lifts, rideRoute } from "./lifts";
import { corridors, neighborhood, forest, markers, refresh } from "./objects";
import { planLine, guide, checkpoint } from "./avoidance.js";
import { riderMix, arrival, traffic, movePeople, knockDown } from "./traffic";
import { flurry } from "./weather";
import { contactAt, contact, clearLines } from "./contact";
import { view } from "./skier";
import { sound, toggle, enabled, impact } from "./sound";
const $ = (id) => document.getElementById(id);
const icons = {
  audio: "M11 4 5 9H2v6h3l6 5z M16 9l6 6m0-6-6 6",
  on: "M11 4 5 9H2v6h3l6 5z M15 8q4 4 0 8 M18 5q7 7 0 14",
  camera: "M3 6h4l2-3h6l2 3h4v14H3z M16 13a4 4 0 1 0-8 0 4 4 0 1 0 8 0",
  settings:
    "M3 6h4m4 0h10M3 18h10m4 0h4M3 12h12m4 0h2M7 4h4v4H7zM15 10h4v4h-4zM13 16h4v4h-4z",
  full: "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6",
  reset: "M4 4v6h6 M4 10a8.5 8.5 0 1 1 1 7",
  play: "M7 5v14l12-7z",
  pause: "M8 5v14m8-14v14",
  down: "M5 9l7 7 7-7",
};
function icon(id, n = id) {
  $(id).innerHTML =
    '<svg width="21" height="21" viewBox="0 0 24 24" stroke="currentColor" stroke-width="' +
    (n === "pause" ? 3 : 1.85) +
    '" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    icons[n] +
    '"/></svg>';
}
for (let id of ["audio", "camera", "settings", "full", "reset", "down"])
  icon(id);
let snow = "natural",
  crowded = true,
  crowdMode = 0,
  snowing = false,
  cycling = false;
let r,
  pos,
  dir,
  d = 0,
  speed = 0,
  lean = 0,
  fall = 0,
  t = 0,
  paused = false,
  auto = true,
  chase = false,
  reset = true,
  remove,
  done = false,
  strain = 0,
  safe = 0,
  pace = 1,
  timeScale = 1,
  lookX = 0,
  lookY = 0,
  drag,
  frame = 0,
  keys = {},
  last = performance.now(),
  lastMap = -1;
const panel = $("panel"),
  content = $("content");
function sync() {
  icon("play", paused ? "play" : "pause");
  $("auto").classList.toggle("active", auto);
  $("manual").classList.toggle("active", !auto);
  document.body.classList.toggle("manual", !auto);
  $("manual").style.display = r.line ? "none" : "";
  $("auto").textContent = r.line ? "Riding" : "Auto";
  $("hint").textContent = r.line
    ? "Drag to look around  ·  Double-click to centre"
    : auto
      ? mobile
        ? "Tap the trail name to change runs"
        : "Choose a run above  ·  Drag to look around"
      : mobile
        ? "Hold arrows to carve  ·  Drag to look around"
        : "← →  Carve     ↑  Tuck     ↓  Brake";
}
const tour = createTour(dialog, picker, (leg, carry) => {
  const previousSpeed = speed,
    rate = timeScale,
    manual = !auto && !r.line;
  const continuous = carry && !leg.route.line && !r.line && leg.offset < 12;
  start(leg.route, true);
  if (carry) timeScale = rate;
  if (continuous) {
    speed = previousSpeed;
    auto = !manual;
    sync();
  }
});
const begin = () => tour.active()?.from ?? 0,
  end = () => tour.active()?.to ?? r.len;
function seek(a) {
  d = clamp(a, begin(), end());
  if (r.line) pos = r.at(d);
  else ({ d, pos } = checkpoint(r, d, plan));
  dir = r.dir(d);
  motion = createMotion(dir);
  safe = d;
  fall = strain = lean = 0;
  done = false;
  reset = true;
  lookX = lookY = 0;
  speed = r.line
    ? r.line.speed
    : r.star && d < r.walk
      ? 1.8
      : r.style?.type === "play"
        ? 2.2
        : 5;
  $("notice").textContent = "";
  refresh();
  if (!r.line) forest(pos.x, pos.z, r);
}
function start(route, inTour = false) {
  if (!inTour) tour.cancel();
  panel.close();
  remove?.();
  r = route;
  clearLines();
  arrival(r);
  auto = true;
  paused = false;
  timeScale = 1;
  trunks.clear();
  surfaceFor(r, snow);
  remove = r.line ? null : markers(r);
  plan = r.line ? null : planLine(r);
  seek(begin());
  $("mountain").textContent =
    r.m.toUpperCase() + (r.line ? "" : " MOUNTAIN  ·  BC");
  $("title").textContent = r.name;
  $("rating").className = "difficulty d" + r.d;
  $("rating").hidden = !!r.line;
  $("rating").style.display = r.line ? "none" : "inline-block";
  sync();
}
function mode(a) {
  if (r.line || done || fall > 0) return;
  if (a && !auto) {
    let v = speed;
    seek(nearest(pos, r));
    speed = v;
  }
  auto = a;
  sync();
}
function pause() {
  if (done) {
    seek(0);
    paused = false;
  } else paused = !paused;
  sync();
}
function enable() {
  toggle();
  icon("audio", enabled ? "on" : "audio");
  $("audio").title = enabled ? "Mute sound" : "Enable sound";
}
$("audio").onclick = enable;
$("play").onclick = pause;
$("manual").onclick = () => mode(false);
$("auto").onclick = () => mode(true);
$("reset").onclick = () => (tour.active() ? tour.restart() : start(r));
$("camera").onclick = () => {
  chase = !chase;
  lookX = lookY = 0;
  reset = true;
};
$("full").onclick = () =>
  document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen?.();
if (!document.fullscreenEnabled) $("full").hidden = true;
$("scrub").oninput = (e) =>
  seek(begin() + (e.target.value * (end() - begin())) / 1000);
addEventListener("keydown", (e) => {
  if (panel.open || e.repeat) return;
  if (e.code === "Space") {
    e.preventDefault();
    pause();
    return;
  }
  if (e.code === "KeyR") $("reset").click();
  if (e.code === "KeyC") $("camera").click();
  if (e.code === "KeyM") enable();
  if (e.code === "KeyA") mode(!auto);
  if (e.code.startsWith("Arrow")) {
    e.preventDefault();
    if (auto && !r.line) mode(false);
  }
  keys[e.code] = true;
});
addEventListener("keyup", (e) => (keys[e.code] = false));
addEventListener("blur", () => {
  keys = {};
  drag = null;
});
for (let b of document.querySelectorAll("[data-key]")) {
  b.onpointerdown = (e) => {
    b.setPointerCapture(e.pointerId);
    keys[b.dataset.key] = true;
  };
  b.onlostpointercapture = () => (keys[b.dataset.key] = false);
}
addEventListener("pointerdown", (e) => {
  if (!e.target.closest("button,input,dialog,select"))
    drag = [e.clientX, e.clientY, lookX, lookY];
});
addEventListener("pointermove", (e) => {
  if (drag) {
    lookX = drag[2] + (e.clientX - drag[0]) * 0.005;
    lookY = clamp(drag[3] + (e.clientY - drag[1]) * 0.004, -1.1, 1.1);
  }
});
addEventListener("pointerup", () => (drag = null));
addEventListener("pointercancel", () => (drag = null));
addEventListener("dblclick", () => (lookX = lookY = 0));
function dialog(html) {
  content.innerHTML = html;
  if (!panel.open) panel.showModal();
  panel.scrollTop = 0;
}
document.querySelector(".close").onclick = () => panel.close();
panel.onclick = (e) => {
  if (e.target === panel) panel.close();
};
const label = (r) =>
  r.near
    ? "Nearby substitute"
    : r.home
      ? "Estimated ski-in"
      : r.star
        ? "Estimated ski-out"
        : r.approx
          ? "Estimated section"
          : "Mapped line";
function picker(tab = "all", multi = false) {
  dialog(
    '<h2>Explore the mountain</h2><input id="find" type="search" placeholder="Search runs and lifts" aria-label="Search runs and lifts"><div class="filters"><select id="zone" aria-label="Mountain"><option value="all">Both mountains</option><option>Whistler</option><option>Blackcomb</option><option value="lift">Lift rides</option></select><select id="level" aria-label="Difficulty"><option value="">All levels</option><option value="1">Green</option><option value="2">Blue</option><option value="3">Black</option><option value="4">Double black</option><option value="5">Parks</option></select></div><p id="count"></p><div id="list"></div>',
  );
  $("find").insertAdjacentHTML(
    "beforebegin",
    '<div class="pickMode"><button id="single">Single run</button><button id="multiple">Plan a route</button></div>',
  );
  $(multi ? "multiple" : "single").classList.add("picked");
  $("single").onclick = () => picker();
  $("multiple").onclick = () => picker("all", true);
  if (multi) {
    $("zone").querySelector('[value="lift"]').remove();
    $("list").classList.add("checklist");
    $("list").insertAdjacentHTML(
      "afterend",
      '<div id="chosen"></div><div class="tripActions"><button id="clearTrip">Clear</button><button id="buildTrip" class="primary"></button></div>',
    );
    tour.setup();
  }
  $("zone").value = tab;
  function list() {
    let zone = $("zone").value,
      q = $("find").value.toLowerCase(),
      level = $("level").value;
    let options = runs
      .filter((a) => !level || a.d == level)
      .filter((a) => zone === "all" || a.m === zone);
    let rides = lifts.flatMap((l) => [
      rideRoute(l, false),
      ...(l.peak ? [rideRoute(l, true)] : []),
    ]);
    if (!multi && !level && (zone === "lift" || zone === "all"))
      options = [
        ...options.slice(0, 2),
        ...rides.filter((a) => a.line.peak),
        ...options.slice(2),
        ...rides.filter((a) => !a.line.peak),
      ];
    options = options.filter((a) =>
      (a.name + " " + a.m + " " + (a.area || ""))
        .toLowerCase()
        .replace("2", "to")
        .includes(q.replace("2", "to")),
    );
    $("count").textContent =
      options.length +
      (multi
        ? " runs · Select in any order"
        : " choices · Select to start automatically");
    $("list").replaceChildren();
    for (let a of options) {
      let b = document.createElement("button");
      b.className = "row";
      b.innerHTML =
        '<i class="difficulty d' +
        (a.d || 5) +
        '"></i><span>' +
        a.name +
        "<em>" +
        a.m +
        " · " +
        (a.line ? "Ride" : label(a)) +
        "</em></span>" +
        distance(a.len);
      if (multi) {
        b.dataset.run = runs.indexOf(a);
        b.setAttribute("aria-pressed", tour.selection.has(a));
        b.onclick = () => tour.toggle(a);
      } else b.onclick = () => start(a);
      $("list").append(b);
    }
    $("list").scrollTop = 0;
  }
  for (let id of ["zone", "level", "find"]) $(id).oninput = list;
  list();
}
$("route").onclick = () => picker();
function map(c, big = false, index = 0) {
  let w = c.width,
    ctx = c.getContext("2d"),
    scale = big ? w / 11000 : w / (r.line ? 3000 : 1050),
    x = big ? 850 : pos.x,
    z = big ? 50 : pos.z;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#1a3047";
  ctx.fillRect(0, 0, w, w);
  ctx.translate(w / 2, w / 2);
  ctx.scale(scale, scale);
  ctx.translate(-x, -z);
  ctx.globalAlpha = big ? 0.88 : 0.55;
  ctx.drawImage(imagery[index], -8005, -8005, 16010, 16010);
  ctx.globalAlpha = 1;
  function stroke(p, color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width / scale;
    ctx.beginPath();
    for (let [a, b] of p) ctx.lineTo(a, b);
    ctx.stroke();
  }
  for (let a of runs) stroke(a.p, "#edf8ff80", big ? 1.2 : 2);
  for (let l of lifts) {
    let a = l.at(0),
      b = l.at(l.len);
    stroke(
      [
        [a.x, a.z],
        [b.x, b.z],
      ],
      "#162538af",
      big ? 2 : 3,
    );
  }
  if (tour.active())
    for (const l of tour.all())
      stroke(
        trace(l).map((p) => [p.x, p.z]),
        l.route.line ? "#ffcf6a" : l.selected ? "#53e5ff" : "#fff",
        big ? 4 : 5,
      );
  const current = tour.active()
    ? trace(tour.active()).map((p) => [p.x, p.z])
    : r.p;
  stroke(current, "#062039", big ? 9 : 12);
  stroke(current, "#53e5ff", big ? 5 : 7);
  ctx.translate(pos.x, pos.z);
  ctx.rotate(Math.atan2(dir.x, -dir.z));
  ctx.scale(1 / scale, 1 / scale);
  ctx.beginPath();
  ctx.moveTo(0, -23);
  ctx.lineTo(16, 16);
  ctx.lineTo(0, 10);
  ctx.lineTo(-16, 16);
  ctx.closePath();
  ctx.fillStyle = "#fff";
  ctx.strokeStyle = "#152a44";
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.fill();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "white";
  ctx.font = "bold 25px Arial";
  ctx.fillText("N", w / 2 - 9, 35);
}
$("map").onclick = () => {
  dialog(
    '<h2>Whistler Blackcomb</h2><select id="season"><option>January 2026 · Winter</option><option>August 2025 · Summer</option><option>April 2026 · Spring</option></select><canvas id="big" width="1000" height="1000"></canvas><p>' +
      r.name +
      " · " +
      (r.line ? "Lift" : label(r)) +
      " · " +
      distance(r.len) +
      '<br>Modified Copernicus Sentinel-2 imagery. Simulation only.</p><button class="primary" id="choose">Choose a run or lift</button>',
  );
  $("season").onchange = () => map($("big"), true, $("season").selectedIndex);
  $("season").onchange();
  $("choose").onclick = () => picker();
};
async function footage() {
  dialog("<h2>Run footage</h2><p>Loading the local index…</p>");
  const [data, review, vision, corridors] = await Promise.all(
    ["/footage.json", "/review.json", "/vision.json", "/corridors.json"].map(
      async (src) => (await fetch(src)).json(),
    ),
  );
  if (
    !panel.open ||
    !content.querySelector("h2")?.textContent.includes("footage")
  )
    return;
  dialog(
    "<h2>Run footage</h2><p>Computer vision scanned every frame of " +
      Object.keys(vision).length +
      ' recordings. Labels link to likely features and can be wrong. Videos may cross several runs. Earlier preview checks are listed separately.</p><input id="find" type="search" placeholder="Search both mountains" aria-label="Search footage"><div id="footList"></div>',
  );
  const field = $("find");
  field.value = r.home ? star.name : r.line ? "" : r.name;
  function draw() {
    const list = $("footList");
    list.replaceChildren();
    for (const item of data
      .filter((a) =>
        (a.name + " " + a.mountain)
          .toLowerCase()
          .includes(field.value.toLowerCase().trim()),
      )
      .sort(
        (a, b) =>
          Number(b.name === r.name && b.mountain === r.m) -
          Number(a.name === r.name && a.mountain === r.m),
      )) {
      const h = document.createElement("h3");
      h.textContent = item.name + " · " + item.mountain;
      list.append(h);
      const info = corridors[item.mountain + "/" + item.name];
      if (info) {
        const note = document.createElement("p");
        const [min, , max] = info.width;
        const [median, steep] = info.pitch;
        const line = runs.find(
          (q) => q.m === item.mountain && q.name === item.name,
        );
        note.textContent =
          [
            info.evidence,
            line?.near
              ? "Nearby substitute"
              : line?.approx
                ? "Estimated line"
                : "Mapped line",
            "Modelled width " + min + "–" + max + " m",
            "Median pitch " + median + "° (95th percentile " + steep + "°)",
          ].join(" · ") +
          ". " +
          (info.observation
            ? "Sample views — " + info.observation + "."
            : "No matching recording found. Width and pitch are terrain estimates.");
        if (item.name === star.name)
          note.textContent =
            "Two estimated access lines. Ski in from Lower Cruiser or walk across Painted Cliff Road and ski out to Merlin’s. Expand each video for landmark timestamps.";
        list.append(note);
      }
      function link(url, label, parent = list) {
        const a = document.createElement("a");
        a.href = url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = label;
        parent.append(a);
      }
      for (const clip of item.clips) {
        link(
          "https://www.youtube.com/watch?v=" + clip.id,
          clip.match + " · " + clip.by + " — " + clip.title,
        );
        if (item.name === star.name && chapters[clip.id]) {
          const details = document.createElement("details");
          const summary = document.createElement("summary");
          summary.textContent =
            "Landmarks and route changes · " +
            chapters[clip.id].length +
            " views";
          details.append(summary);
          list.append(details);
          for (const [s, caption] of chapters[clip.id]) {
            link(
              "https://www.youtube.com/watch?v=" + clip.id + "&t=" + s + "s",
              Math.floor(s / 60) +
                ":" +
                String(s % 60).padStart(2, "0") +
                " · " +
                caption,
              details,
            );
          }
        }
        const views = info?.refs
          .filter((a) => a[0] === clip.id)
          .flatMap((a) => a.slice(1));
        if (views)
          for (const s of new Set(views)) {
            link(
              "https://www.youtube.com/watch?v=" + clip.id + "&t=" + s + "s",
              "Terrain view · " +
                Math.floor(s / 60) +
                ":" +
                String(s % 60).padStart(2, "0"),
            );
          }
        const analysis = vision[clip.id];
        if (analysis) {
          const row = document.createElement("div");
          row.className = "sample analysis";
          row.textContent =
            analysis.frames.toLocaleString() + " frames analysed";
          const links = document.createElement("div");
          for (const [cue, at] of Object.entries(analysis.cues).sort(
            (a, b) => a[1] - b[1],
          )) {
            const a = document.createElement("a");
            a.href =
              "https://www.youtube.com/watch?v=" + clip.id + "&t=" + at + "s";
            a.target = "_blank";
            a.rel = "noopener noreferrer";
            a.textContent =
              cue +
              " " +
              Math.floor(at / 60) +
              ":" +
              String(at % 60).padStart(2, "0");
            links.append(a);
          }
          row.append(links);
          list.append(row);
        }
        const check = review[clip.id];
        if (!check) continue;
        const detail = document.createElement("div");
        detail.className = "sample";
        detail.textContent =
          check.method +
          (check.width ? " · " + check.width + "px" : "") +
          " · " +
          check.cue;
        const line = document.createElement("div");
        for (const time of new Set(check.times)) {
          const a = document.createElement("a");
          a.href =
            "https://www.youtube.com/watch?v=" + clip.id + "&t=" + time + "s";
          a.textContent =
            Math.floor(time / 60) + ":" + String(time % 60).padStart(2, "0");
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          line.append(a);
        }
        detail.append(line);
        list.append(detail);
      }
      link(
        "https://www.youtube.com/results?search_query=" +
          encodeURIComponent(
            item.name + " " + item.mountain + " Whistler skiing POV",
          ),
        item.clips.length
          ? "Search for more footage ↗"
          : "No named match · Search YouTube ↗",
      );
    }
    if (!list.children.length) list.textContent = "No matching trail";
  }
  field.oninput = draw;
  field.onfocus = () => field.select();
  draw();
}

$("settings").onclick = () => {
  dialog(
    '<h2>Ride settings</h2><label>Light and visibility<select id="weather"><option>Bluebird</option><option>Late afternoon</option><option>Mountain fog</option><option>Snow flurries</option><option>Mountain cycle</option></select></label><label>Other riders<select id="people"><option>Skiers and snowboarders</option><option>Skiers only</option><option>Snowboarders only</option><option>Off</option></select></label><label>Snow surface<select id="snow"><option value="natural">Natural · terrain and shade</option><option value="ice">Hard ice</option><option value="0">Freshly groomed</option><option value="0.5">Mixed snow</option><option value="1">Deep powder</option></select></label><label>Display<select id="display"><option>Desktop</option><option>Mobile · touch controls and lighter graphics</option></select></label><label>Auto pace<select id="pace"><option value=".7">Cruise</option><option value="1">Natural</option><option value="1.4">Fast</option></select></label><label>Playback speed<select id="rate"><option value="1">Real time</option><option value="2">2×</option><option value="5">5×</option></select></label><p>Drag to look around. Double-click to centre. Use C to change cameras, M for audio, Space to pause, R to restart and A to switch modes. In manual mode, steer with ← →, tuck with ↑ and brake with ↓. Switch to Auto to return to the route.</p><button class="primary" id="lift">Ride a lift</button> <button class="primary" id="footage">Run footage</button><p>Scans adapted for animation under <a href="https://creativecommons.org/licenses/by/3.0/">CC BY 3.0</a> · <a href="https://www.artec3d.com/3d-models/full-body-scan">Full body by Artec Group Inc.</a> · <a href="https://github.com/keijiro/InfiniteScan">Lee Perry-Smith / Infinite-Realities</a>. Trail lines © <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap contributors</a> via OpenSkiMap. Mapzen terrain and Natural Resources Canada HRDEM. Modified Copernicus Sentinel data 2025–26. Estimated sections and substitutes are labelled. For simulation only. <a href="/audit.json" target="_blank">Imagery checks</a></p>',
  );
  $("footage").onclick = footage;
  $("people").selectedIndex = crowdMode;
  $("people").onchange = (e) => {
    crowdMode = e.target.selectedIndex;
    crowded = crowdMode !== 3;
    riderMix(crowdMode);
    reset = true;
  };
  $("weather").selectedIndex = cycling
    ? 4
    : snowing
      ? 3
      : uniforms.warm.value
        ? 1
        : uniforms.storm.value
          ? 2
          : 0;
  $("weather").onchange = (e) => {
    cycling = e.target.selectedIndex === 4;
    uniforms.warm.value = +(e.target.selectedIndex === 1);
    snowing = e.target.selectedIndex === 3;
    uniforms.storm.value = snowing ? 0.84 : +(e.target.selectedIndex === 2);
  };
  $("snow").value = snow;
  $("snow").onchange = (e) => {
    snow = e.target.value;
    surfaceFor(r, snow);
    reset = true;
  };
  $("display").selectedIndex = +mobile;
  $("display").onchange = (e) => {
    compact(!!e.target.selectedIndex);
    refresh();
    reset = true;
    sync();
  };
  $("pace").value = pace;
  $("pace").onchange = (e) => (pace = +e.target.value);
  $("rate").value = timeScale;
  $("rate").onchange = (e) => (timeScale = +e.target.value);
  $("lift").onclick = () => picker("lift");
};
function finish() {
  paused = done = true;
  if (tour.active()) {
    if (tour.next() && done) {
      speed = 0;
      sync();
    }
    return;
  }
  speed = 0;
  sync();
  let choices = r.home
    ? [star]
    : r.line
      ? runs
          .filter((a) => !a.near && !a.star)
          .sort((a, b) => a.at(0).distanceTo(pos) - b.at(0).distanceTo(pos))
          .slice(0, 4)
      : lifts
          .map((l) =>
            rideRoute(
              l,
              l.peak && l.at(l.len).distanceTo(pos) < l.at(0).distanceTo(pos),
            ),
          )
          .sort((a, b) => a.at(0).distanceTo(pos) - b.at(0).distanceTo(pos))
          .slice(0, 3);
  dialog(
    "<h2>" +
      (r.line ? "Arrived" : "Run complete") +
      "</h2><p>" +
      r.name +
      " · " +
      distance(r.len) +
      "</p><h3>" +
      (r.home
        ? "Continue on foot to the ski-out"
        : r.line
          ? "Nearby runs"
          : "Nearby lifts") +
      '</h3><div id="next"></div><button class="primary" id="again">Replay</button><button class="row" id="more">Explore all runs and lifts</button>',
  );
  for (let a of choices) {
    let b = document.createElement("button");
    b.className = "row";
    b.textContent =
      a.name + " · " + distance(a.at(0).distanceTo(pos)) + " away";
    b.onclick = () => start(a);
    $("next").append(b);
  }
  $("again").onclick = () => start(r);
  $("more").onclick = () => picker();
}
const slide = V();
function step(dt) {
  t += dt;
  if (cycling) {
    const phase = (t * Math.PI) / 90;
    uniforms.storm.value = 0.92 * clamp(0.34 - 0.7 * Math.cos(phase));
    uniforms.warm.value =
      Math.pow(0.5 + 0.5 * Math.sin(phase), 3) * (1 - uniforms.storm.value);
    snowing = clamp((uniforms.storm.value - 0.38) * 2);
  }
  if (fall > 0) {
    movePeople(r, pos, pos, d, dt, crowded && !r.home, 0, false);
    const next = pos.clone().addScaledVector(slide, dt);
    if (obstacle(pos, next)) slide.setScalar(0);
    else {
      pos.copy(next);
      pos.y = H(pos.x, pos.z);
    }
    slide.multiplyScalar(Math.exp(-dt * (3.4 - motion.ice)));
    fall -= dt;
    if (fall <= 0) {
      seek(safe);
      speed = 1.5;
    }
    return;
  }
  if (r.line) {
    speed = r.line.speed;
    d = Math.min(r.len, d + dt * speed);
    pos = r.at(d);
    dir = r.dir(d);
  } else {
    const before = pos.clone(),
      startD = d;
    const out = advance(motion, r, pos, d, speed, auto, keys, dt, pace);
    pos = out.pos;
    speed = out.speed;
    d = out.d;
    dir = out.dir;
    lean = motion.roll;
    if (auto) guide(r, d, pos, plan);
    const solid = obstacle(before, pos);
    const other = movePeople(r, before, pos, d, dt, crowded && !r.home, speed);
    const hit = other && (!solid || other.t < solid.t) ? other : solid;
    strain = motion.stress;
    if (
      hit ||
      (!auto && strain > 0.95) ||
      Math.max(Math.abs(pos.x), Math.abs(pos.z)) > 7750
    ) {
      if (hit) {
        if (hit.skier) knockDown(hit);
        const fraction = Math.max(
          0,
          hit.t - 0.02 / Math.max(0.02, before.distanceTo(pos)),
        );
        pos.lerp(before, 1 - fraction);
        d = startD + (d - startD) * fraction;
        pos.y = H(pos.x, pos.z);
      }
      slide
        .copy(dir)
        .multiplyScalar(hit && !hit.skier ? 0 : Math.min(10, speed * 0.52));
      motion.air = motion.vertical = 0;
      fall = 2.1;
      speed = 0;
      impact();
      $("notice").textContent =
        (hit?.skier
          ? hit.skier.board
            ? "Snowboarder collision"
            : "Skier collision"
          : hit
            ? hit.kind + " impact"
            : "Wipeout") + " · Getting back up…";
      return;
    }
    if (auto || gap(pos.x, pos.z) < 10) safe = Math.max(0, d - 5);
    if (auto) {
      if (d >= end() - 0.2) finish();
      return;
    }
    if (pos.distanceTo(r.at(end())) > 10) return;
  }
  if (d >= end() - 0.2 || !auto) finish();
}
function animate(now) {
  let dt = clamp((now - last) / 1000, 0.001, 0.09);
  last = now;
  frame++;
  let freeze = paused || panel.open || document.hidden;
  if (!freeze) {
    if (!auto && !r.line && !done && fall <= 0 && frame % 6 === 0)
      d = nearest(pos, r);
    let u = dt * timeScale;
    while (u > 0 && !done) {
      step(Math.min(u, 0.025));
      u -= 0.025;
    }
  }
  if (!drag && !r.line && !freeze) {
    lookX *= Math.exp(-dt * 2.8);
    lookY *= Math.exp(-dt * 2.8);
  }
  if (r.line) {
    lookX += dt * (+!!keys.ArrowLeft - +!!keys.ArrowRight);
    lookY = clamp(lookY + dt * (+!!keys.ArrowUp - +!!keys.ArrowDown), -1, 1);
  }
  let walk = r.star && d < r.walk;
  if (!freeze || reset || drag || lookX || lookY || frame % 6 === 0) {
    contactAt(
      pos,
      dir,
      speed,
      lean,
      motion.brake,
      freeze ? 0 : dt,
      reset,
      !r.line && !walk,
      motion,
    );
    contact.slide = Math.max(contact.slide, motion.skid);
    forest(pos.x, pos.z, r);
    moveLifts(t, r, d);
    traffic(r, pos, d, crowded && !r.home);
    flurry(snowing);
    // A short glance towards the fence on the approach. Leave the camera
    // alone while the player looks around or uses the chase view.
    const glance =
      walk && auto && !drag && !chase
        ? Math.exp(-(((d - r.entry + 3.4) / 4.1) ** 2)) *
          clamp(1 - Math.hypot(lookX, lookY) * 3)
        : 0;
    view({
      pos,
      dir,
      dt,
      lean,
      motion,
      t,
      speed,
      lookX: lookX - glance * (innerWidth < innerHeight ? 0.71 : 0.36),
      lookY: lookY - glance * 0.09,
      fall: clamp(Math.min((2.1 - fall) * 3, fall * 3)),
      chase,
      ride: r.line,
      walk,
      reset,
    });
    render(t);
    reset = false;
  }
  sound(
    t,
    speed,
    lean,
    gap(pos.x, pos.z) > 15 ? 1 : 0.1 + 0.8 * uniforms.snowType.value,
    r.line,
    walk,
    freeze,
    contact,
    r.reverse ? r.len - d : d,
    uniforms.storm.value,
    pos.y,
  );
  if (frame % 5 === 1 || done || reset) {
    $("speed").textContent = Math.round(speed * 3.6);
    $("alt").textContent = Math.round(pos.y).toLocaleString("en-US");
    $("drop").textContent = Math.round(
      Math.abs(r.at(0).y - pos.y),
    ).toLocaleString("en-US");
    $("scrub").value = ((d - begin()) / (end() - begin())) * 1000;
    $("detail").textContent =
      (r.home
        ? d < r.turn - 20
          ? "Lower Cruiser approach"
          : d < r.cut - 10
            ? "Residential Access"
            : d < r.cabins
              ? "Mountain Star · forest cut"
              : "Townhouse passage"
        : r.star
          ? walk
            ? d < r.cross - 4
              ? "Walk to Painted Cliff Road"
              : d < r.entry - 4
                ? "Cross Painted Cliff turnaround"
                : "Mountain Access · walk to the hydrant"
            : d < r.merge
              ? "Ski-out trail"
              : "Lower Merlin’s"
          : r.line
            ? "Lift ride"
            : r.near
              ? "Nearby substitute"
              : r.approx
                ? "Estimated section"
                : ["", "Easy", "Intermediate", "Advanced", "Expert", "Park"][
                    r.d
                  ]) +
      "  ·  " +
      distance(Math.max(0, end() - d)) +
      " remaining";
    map($("mini"));
  }
  requestAnimationFrame(animate);
}
corridors.push(...lifts);
neighborhood(star, skiHome);

landmarks(runs, star);
for (const [, , , polygon, custom] of roofs) {
  if (custom) continue;
  world.add(
    "Building",
    polygon.map(([x, z]) => ({ x, z })),
  );
}
start(runs.find((a) => a.name === "Peak to Creek Lower"));
$("loading").remove();
requestAnimationFrame(animate);
