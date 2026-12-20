// Visual classes from SAMPLES.md. These are modelling choices, never
// geographic control points. Widths are half-width limits in metres.
// Traverses use a signed raised edge, positive on the skier's right.
const presets = {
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
  "Lakeside Bowl|Brownlie Basin|Blackcomb Glacier|Showcase Bowl|Diamond Bowl|Sapphire Bowl|Garnet Bowl|Jersey Cream Bowl|Ruby Bowl|Secret Bowl|Whistler Bowl|T-Bar Bowl|Bagel Bowl|Glacier Bowl|West Bowl|Flute Bowl|North Flute Bowl|Rhapsody Bowl|Sun Bowl|Little Whistler|Boomer Bowl|Piccolo Face|The Saddle|Low Roll|Headwall|The Cirque|West Cirque|Shale Slope|Harmony Horseshoes",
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
