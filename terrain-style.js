import { profiles } from "./profiles.js";
// Visual classes from SAMPLES.md. These are modelling choices, never
// geographic control points. Widths are half-width limits in metres.
// Traverses use a signed raised edge, positive on the skier's right.
const presets = {
  access: { pace: 0.8, depth: 0.14, rough: 0.13, spacing: 78 },
  piste: { cap: 17, pace: 0.93, depth: 0.14, rough: 0.12, spacing: 64 },
  steep: { cap: 13, pace: 0.84, depth: 0.45, rough: 0.43, spacing: 108 },
  rolling: { cap: 14, pace: 0.86, depth: 0.29, rough: 0.51, spacing: 93 },
  race: { floor: 11, pace: 1.06, depth: 0.055, rough: 0.045, spacing: 44 },
  face: {
    cap: 16,
    pace: 0.81,
    depth: 0.5,
    rough: 0.43,
    spacing: 115,
    exposed: true,
  },
  glade: {
    cap: 4.8,
    pace: 0.69,
    depth: 0.6,
    rough: 0.45,
    spacing: 175,
    trees: true,
  },
  sparse: {
    cap: 6.7,
    pace: 0.76,
    depth: 0.52,
    rough: 0.38,
    spacing: 140,
    trees: true,
    sparse: true,
  },
  traverse: { cap: 7.8, pace: 0.78, depth: 0.12, rough: 0.07, spacing: 82 },
  bowl: {
    floor: 16,
    pace: 0.96,
    depth: 0.42,
    rough: 0.33,
    spacing: 116,
    exposed: true,
  },
  shoulder: {
    floor: 13,
    pace: 1,
    depth: 0.13,
    rough: 0.11,
    spacing: 65,
    exposed: true,
  },
  chute: {
    cap: 6.2,
    pace: 0.65,
    depth: 0.54,
    rough: 0.56,
    spacing: 200,
    exposed: true,
  },
  bumps: { cap: 12, pace: 0.73, depth: 0.39, rough: 0.97, spacing: 132 },
  boulevard: { floor: 13, pace: 0.96, depth: 0.1, rough: 0.07, spacing: 50 },
  learning: { floor: 12, pace: 0.54, depth: 0.09, rough: 0.04, spacing: 31 },
  play: { cap: 4.3, pace: 0.43, depth: 0.17, rough: 0.09, spacing: 84 },
  park: { pace: 0.85, depth: 0.12, rough: 0.05, spacing: 87 },
};
const names = new Map();
function group(style, list) {
  for (const name of list.split("|")) names.set(name, style);
}
group(
  "glade",
  "Bark Sandwich|Gnarly Knots|Little Cub|Raptor's Ride|Watch Out|Where's Joe|Log Jam|Overbite|Zudrell's|The Glades|Harvey's|Glissando Glades|Ratfink",
);
group(
  "sparse",
  "Arthur's Choice|Outer Limits|Yard Sale|Rabbit Tracks|Robertson's|Davies Dervish|Staccato Glades",
);
group(
  "traverse",
  "Sunset Boulevard|7th Avenue|Crystal Road|School Marm|Highway 86|Bear Cub|Kadenwood Trail|Lakeside Traverse|Burnt Stew Trail|Pika's Traverse|Mathews' Traverse|Northern Lights|Glacier Road|Crystal Traverse|Pony Trail Cat Track",
);
group(
  "bowl",
  "Lakeside Bowl|Brownlie Basin|Blackcomb Glacier|Showcase Bowl|Diamond Bowl|Sapphire Bowl|Garnet Bowl|Jersey Cream Bowl|Ruby Bowl|Secret Bowl|Whistler Bowl|T-Bar Bowl|Bagel Bowl|Glacier Bowl|West Bowl|Flute Bowl|North Flute Bowl|Rhapsody Bowl|Sun Bowl|Little Whistler|Boomer Bowl|Piccolo Face|Low Roll|Headwall|The Cirque|West Cirque|Shale Slope|Harmony Horseshoes",
);
group(
  "shoulder",
  "Cloud Nine Upper|Hugh's Heaven Upper|Panorama Upper|Southside Green|Greenline Upper|Peak to Creek Upper|Harmony Ridge|Harmony Piste|Ridge Runner Upper|T-Bar Run|Blue Line",
);
group(
  "chute",
  "Pakalolo|Saudan Couloir|Cougar Chutes|Quasar|The Couloir|Sylvain|Goat's Gully",
);
group(
  "bumps",
  "Sunburn|Camel Humps|Bernie's Bumps|Stoker - Bumps|Cruiser Bumps|Seppo's|Franz's Meadows|Rider's Revenge|Horstman Face",
);
group(
  "boulevard",
  "Cruiser|Ridge Runner Lower|Springboard|Rock & Roll|Ego Bowl|Papoose|Honeycomb|Shorthorn|Sidewinder|Olympic|Jersey Cream|Dave Murray Downhill|Jolly Green Giant|Jeff's Ode to Joy|Adagio|Wishbone|Easy Out|Whiskey Jack|Orange Peel|Grubstake|Marmot|Mainline|Pig Alley",
);
group("learning", "Yellow Brick Road|Super Carpet|Big Easy");
group("play", "Tree Fort|Magic Castle|Magic Castle Green|Magic Castle Blue");
group(
  "park",
  "Grey Line|Highest Level|Mini Pipe|Racer Alley|Bobcat Park|Chipmunk Park|Ego Park",
);
export function styleFor(r) {
  const profile = profiles[r.m + "/" + r.name];
  if (r.home) return { type: "access", bank: 0, ...presets.access, pace: 0.58 };
  if (r.star) return { type: "access", bank: 0, ...presets.access };
  // The narrow lip opens onto the glacier. Preserve the local half-widths
  // instead of imposing the alpine bowl minimum on the entire descent.
  if (r.name === "The Saddle" && r.m === "Whistler")
    return {
      type: "saddle",
      floor: 5,
      cap: 22,
      exposed: true,
      pace: 0.91,
      depth: 0.19,
      rough: 0.22,
      spacing: 103,
      local: (d, channel) =>
        channel === 0
          ? 0.68 + 0.32 * Math.min(1, Math.max(0, (d - 32) / 135))
          : 1,
    };
  if (profile) {
    const [type, width, grade, trees, values] = profile;
    const style = { type, bank: 0, ...presets[type] };
    style.pace *= Math.max(
      0.88,
      1.02 - Math.max(0, grade - 0.18) * 0.18 - trees * 0.045,
    );
    style.spacing = Math.round(style.spacing * (0.94 + trees * 0.22));
    style.rough *= 0.88 + Math.min(0.34, Math.abs(grade) * 0.65 + trees * 0.1);
    if (type === "traverse") style.cap = Math.min(8.6, Math.max(4.2, width));
    style.local = (d, channel) => {
      const f = Math.max(0, Math.min(d / 40, values.length / 2 - 1));
      const i = Math.floor(f) * 2 + channel;
      return (
        (values[i] + ((values[i + 2] ?? values[i]) - values[i]) * (f % 1)) *
        0.01
      );
    };
    return style;
  }
  const type =
    names.get(r.name) ||
    names.get(r.name.replace(/(?: -)? (Upper|Lower|Mid)$/, ""));
  const bank =
    r.name === "Sunset Boulevard"
      ? 1
      : r.name.startsWith("Burnt Stew Trail")
        ? -1
        : 0;
  return { type: type || "default", bank, ...presets[type] };
}
