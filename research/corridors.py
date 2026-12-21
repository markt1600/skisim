"""Rebuild from the pre-audit terrain and a local OpenSkiMap extract.
Run in the repository root. See GEOGRAPHY.md for schema and limitations.
"""

import json, sys, subprocess
from pathlib import Path
import numpy as np
from scipy.ndimage import (
    gaussian_filter,
    gaussian_filter1d,
    map_coordinates,
    distance_transform_edt,
)
from PIL import Image, ImageDraw
import shapely as sh

p = Path("public")


def original(name):
    return subprocess.check_output(["git", "show", "079e2c7:public/" + name])


def key(r):
    return r["m"] + "/" + r["name"]


def coord(c):
    a = np.asarray(c)
    return np.column_stack(((a[:, 0] + 122.943) * 71430, (50.085 - a[:, 1]) * 111320))


def grid(a, x, z):
    return map_coordinates(a, [800 + z / 10, 800 + x / 10], order=1, mode="nearest")


def lengths(a):
    return np.r_[0, np.cumsum(np.linalg.norm(np.diff(a, axis=0), axis=1))]


def point(a, d):
    return np.array([np.interp(d, lengths(a), v) for v in a.T])


def put(name, v):
    (p / name).write_text(json.dumps(v, separators=(",", ":")), encoding="utf8")


features = json.loads(Path(sys.argv[1]).read_bytes())
lines = [
    (name, coord(c), np.array(c)[:, 2])
    for name, _, g, c in features
    if g == "LineString"
]
areas = {
    name: sh.Polygon(coord(c[0])).buffer(0)
    for name, _, g, c in features
    if g == "Polygon"
}
runs = json.loads(original("runs.json"))
audit = json.loads(original("audit.json"))
by = {key(r): r for r in runs}
obs = json.loads(Path("research/observations.json").read_bytes())
assert by.keys() == obs.keys()
base = np.frombuffer(original("snow.bin"), "<u2").reshape(1601, 1601) / 10
wood = np.asarray(Image.open(p / "relief.webp"))[:, :, 2] / 255
snow = np.maximum.reduce(
    [
        np.array(Image.open(p / (s + ".webp")))[:, :, 1].astype(float)
        for s in ("winter", "spring")
    ]
)


# Restore missing branches at split boundaries. Keep the mapped vertices.
def src(name, n):
    return next(a.round(1) for k, a, _ in lines if k == name and len(a) == n)


def split(name, n, parts, stops):
    a = src(name, n)
    d = lengths(a)
    for part, start, end in zip(parts, stops, stops[1:]):
        s, t = start * d[-1], end * d[-1]
        ps = np.vstack(
            [point(a, s), a[(d > s + 0.3) & (d < t - 0.3)], point(a, t)]
        ).round(1)
        by[part]["p"] = ps.tolist()


split(
    "Green Line",
    350,
    ["Blackcomb/Greenline Mid", "Blackcomb/Greenline Lower"],
    [0, 0.5, 1],
)
split(
    "Franz's",
    105,
    ["Whistler/Franz's Upper", "Whistler/Franz's Mid", "Whistler/Franz's Lower"],
    [0, 0.33, 0.66, 1],
)
# The upper DMD was truncated where the shared Bear Cub link ended.
upper = by["Whistler/Dave Murray Downhill Upper"]["p"]
race_link = src("Dave Murray Downhill - Upper", 32).tolist()
assert (
    upper[-1] == race_link[0]
    and race_link[-1] == by["Whistler/Dave Murray Downhill Lower"]["p"][0]
)
upper.extend(race_link[1:])
cruiser = src("Cruiser", 82)
branch = src("Cruiser - Lower", 9)
lower = by["Blackcomb/Cruiser Lower"]
assert np.allclose(cruiser[-1], branch[0]) and np.allclose(branch[-1], lower["p"][10])
by["Blackcomb/Cruiser Upper"]["p"] = cruiser.tolist()
lower["p"] = branch.tolist() + lower["p"][11:]
# Source segments had a synthetic 14 m eastward bulge. Keep stand-ins on
# their actual reference alignment instead of cutting across banks or trees.
for r in runs:
    if r.get("near"):
        a = np.array(r["p"], float)
        a[:, 0] -= 14 * np.sin(np.linspace(0, np.pi, len(a)))
        r["p"] = a.round(1).tolist()

# Fit a common terrain field so that crossing runs agree. Thin repeated
# vertices, suppress outliers, and keep the high-resolution base surveys.
xyz = np.vstack([np.column_stack((a, z)) for _, a, z in lines])
xyz = np.unique(xyz.round(1), axis=0)
x, z, y = xyz.T
err = y - grid(base, x, z)
keep = (np.maximum(abs(x), abs(z)) < 7800) & (abs(err) < 12) & (y > 950)
x, z, err = x[keep], z[keep], err[keep]


def residual(mask):
    w = np.zeros_like(base)
    total = w.copy()
    for a in (0, 1):
        for b in (0, 1):
            u, v = 800 + x[mask] / 10, 800 + z[mask] / 10
            k = (v.astype(int) + b, u.astype(int) + a)
            f = abs(1 - a - u % 1) * abs(1 - b - v % 1)
            np.add.at(w, k, f)
            np.add.at(total, k, f * np.clip(err[mask], -6, 6))
    # Limit the blend outside the trail network and avoid abrupt slope changes.
    field = gaussian_filter(total, 1.65) / (gaussian_filter(w, 1.65) + 0.036)
    return 0.65 * field * np.clip((base - 950) / 220, 0, 1)


test = np.arange(len(x)) % 5 == 2
check = grid(residual(~test), x[test], z[test])
print(
    "Withheld vertex MAE",
    len(check),
    np.mean(abs(err[test])),
    np.mean(abs(err[test] - check)),
)
assert np.mean(abs(err[test] - check)) < np.mean(abs(err[test]))
delta = residual(np.ones_like(test))
# Preserve existing ground beneath each bare-earth patch, including its feather.
Z, X = np.ogrid[-8000:8010:10, -8000:8010:10]
for cx, cz, half in [(-50, -3260, 560), (-3260, -770, 520), (-848, -3490, 620)]:
    delta *= np.clip((np.maximum(abs(X - cx), abs(Z - cz)) - half) / 80, 0, 1)
h = np.round(base + delta, 1)
np.rint(h * 10).astype("<u2").tofile(p / "snow.bin")
print("Elevation anchors", len(err), "max correction", abs(h - base).max())

# Half-width ranges describe the skied line. They do not fence off open bowls.
bounds = dict(
    bench=(4, 8),
    narrow=(3.5, 6),
    broad=(9, 20),
    wide=(12, 24),
    ridge=(8, 19),
    trees=(3, 5),
    glade=(4, 7),
    piste=(7, 15),
    steep=(6, 13),
    bumps=(5, 11),
    chute=(3.6, 8),
    rock=(4, 13),
    park=(6, 14),
    bowl=(9, 23),
    glacier=(15, 26),
    race=(10, 21),
    access=(3.5, 4.3),
    saddle=(5, 22),
)
aliases = {
    "Xhiggy's Meadow": "Xhiggy's Meadows",
    "Flute Bowl": "Main Flute Bowl",
    "Little Whistler": "Little Whistler Bowl",
    "Harmony Horseshoes": "Horseshoe Bowl",
    "So Sweet": "So Sweet Glades Area",
    "School Yard": "School Yard Training Area",
    "Gnarly Knots": "Gnarly Knots Glades",
    "Little Cub": "Little Cub Glade Area",
    "Outer Limits": "Outer Limits Glades",
    "Bark Sandwich": "Barksandwich Glades Area",
    "Renegade": "Renegade Glade Area",
    "Rider's Revenge": "Rider's Revenge Glades",
    "Zudrell's": "Zurdell's Glades",
    "Arthur's Choice": "Arthur's Choice Glades",
    "Log Jam": "Log Jam Glades",
}
summary = {}
for r, record in zip(runs, audit):
    name = r["name"]
    ref = obs[key(r)]
    shape = ref["shape"]
    clips = ref["clips"]
    assert name == record["name"] and r["m"] == record["mountain"]
    a = np.array(r["p"])
    length = lengths(a)[-1]
    d = np.arange(0, length + 10, 10).clip(max=length)
    x, z = point(a, d)
    v = point(a, d + 10) - point(a, d - 10)
    v /= np.maximum(0.001, np.linalg.norm(v, axis=0))
    nx, nz = -v[1], v[0]

    def side(arr, w):
        return grid(arr, x + nx * w, z + nz * w)

    def slope(arr):
        return (
            grid(arr, *point(a, d - 15)) - grid(arr, *point(a, d + 15))
        ) / np.maximum(1, np.minimum(d, 15) + np.minimum(length - d, 15))

    grade = slope(h)
    cross = (side(h, 15) - side(h, -15)) / 30
    bend = np.linalg.norm(np.gradient(v, axis=1), axis=0)
    low, high = bounds[shape]
    # Avoid allowing a single off-centre tree or a cast shadow to close a piste.
    # Look for a persistent obstruction and use each margin independently.
    offsets = np.arange(4, 35, 2)[:, None]
    margins = []
    poly = areas.get(aliases.get(name, name))
    inside = (
        poly is not None
        and np.mean(sh.contains_xy(poly, x, z)) > 0.6
        and not r.get("near")
    )
    for sign in [-1, 1]:
        u = offsets * sign
        dense = side(wood, u)
        dark = side(snow, u) < 134
        rise = (side(h, u + sign * 6) - side(h, u - sign * 3)) / 9
        barrier = (
            ((dense > 0.54) & dark)
            | (dense > 0.79)
            | ((rise > 0.78) & (rise > abs(cross) + 0.2))
        )
        if inside:
            barrier |= ~sh.contains_xy(poly, x + nx * u, z + nz * u) & sh.contains_xy(
                poly, x, z
            )
        wall = barrier[1:] & barrier[:-1]
        margins.append(np.where(wall, offsets[:-1], 36).min(axis=0))
    # Only use the scene-wide tree signal if two different recordings agree.
    good = [
        c
        for c in clips
        if c["match"] == "Title" and c["windows"] >= 7 and c["score"] > 0.48
    ]
    tree = 0
    if len(good) >= 2 and not r.get("near"):
        ts = [c["tree"] for c in good]
        if np.ptp(ts) < 0.15:
            tree = np.clip((np.median(ts) - 0.14) * 0.5, -0.045, 0.12)
    demand = np.clip(
        0.53 * np.maximum(grade - 0.19, 0) + 0.34 * abs(cross) + 0.79 * bend, 0, 0.86
    )
    target = high - (high - low) * (0.12 + demand)
    target *= 1 - tree
    available = 0.68 * np.minimum(*margins) + 0.32 * np.maximum(*margins)
    raw = np.minimum(target, 0.92 * available)
    width = gaussian_filter1d(np.clip(raw, low * 0.78, high), 1.45, mode="nearest")
    # Preserve the short rock gates and open up on their runouts.
    if name in ("Pakalolo", "Quasar", "Saudan Couloir", "The Couloir", "Goat's Gully"):
        lip, exit = {
            "Pakalolo": (12, 83),
            "Quasar": (25, 77),
            "Saudan Couloir": (30, 120),
            "The Couloir": (15, 90),
            "Goat's Gully": (20, 85),
        }[name]
        width = np.minimum(
            width, np.interp(d, [0, lip, exit, exit + 60], [6, 4.1, 4.8, 8])
        )
    # Local pinch points. Visual width envelopes are estimates. Use the
    # strongest sustained pitch to position the steepest rock gates.
    gates = {
        "Stephan's Chute": (3.7, 36),
        "Blow Hole": (4.3, 31),
        "Cougar Chutes": (4.6, 40),
        "Staircase": (5.5, 51),
        "West Cirque": (5.4, 35),
        "The Cirque": (6.4, 40),
        "Harmony Horseshoes": (4.8, 31),
        "Gun Barrels": (4.5, 33),
        "Monday's": (5.4, 36),
        "Rock Alley": (5.8, 37),
        "Sylvain": (4.4, 27),
    }
    if name in gates:
        throat, radius = gates[name]
        sustained = gaussian_filter1d(grade, 1.75)
        pivot = d[np.argmax(sustained)]
        width = np.minimum(
            width,
            throat + (high - throat) * (1 - np.exp(-0.5 * ((d - pivot) / radius) ** 2)),
        )
    if name in (
        "Crystal Road",
        "Sunset Boulevard",
        "Kadenwood Trail",
        "Over Easy",
        "Highway 86 Lower",
    ):
        width = np.minimum(width, 5.1 + 0.85 * np.clip(1 - np.abs(cross) * 2, 0, 1))
    if name == "Merlin":
        width = np.maximum(
            width, np.interp(d / length, [0, 0.65, 0.92, 1], [6, 8, 17, 16])
        )
    if name == "Greenline Mid":
        # The views also include the upper alpine section. Keep the wooded
        # mid-mountain road consistent with the contiguous lower section.
        width = np.minimum(
            width,
            np.interp(d / length, [0, 0.25, 0.65, 0.94, 1], [10, 7.4, 8.9, 7.2, 7]),
        )
    if name == "The Saddle":
        width = np.interp(d, np.arange(len(r["w"])) * 10, r["w"])
    if r.get("star"):
        width = np.where(
            d < r["walk"],
            4,
            np.where(
                d < r["merge"],
                2.2,
                np.interp(d - r["merge"], [0, 35, 170, 360], [4, 9, 14, 17]),
            ),
        )
    r["shape"] = shape
    r["w"] = width.round(2).tolist()
    # Surface response and signed uphill shoulder for local terrain rendering.
    bank = np.clip(cross * 1.95, -1, 1) * np.clip((12 - width) / 6, 0, 1)
    if shape in ("trees", "glade", "access", "saddle") or r.get("star"):
        bank *= 0
    rough = np.clip(
        0.91 + 0.42 * np.maximum(grade - 0.18, 0) + 0.18 * abs(cross), 0.9, 1.23
    )
    r["section"] = (
        np.rint(
            np.stack([gaussian_filter1d(bank, 1.7), gaussian_filter1d(rough, 1.3)], 1)
            * 100
        )
        .astype(int)
        .ravel()
        .tolist()
    )
    # Re-run seasonal checks along the actual current line, including new joins.
    t = np.arange(0, length, 5)
    u, b = point(a, t)
    ok = (
        np.maximum.reduce(
            [
                grid(snow, u + dx, b + dz)
                for dx, dz in ((0, 0), (5, 0), (-5, 0), (0, 5), (0, -5))
            ]
        )
        > 145
    )
    spans = [
        [int(t[j]), int(t[k - 1])]
        for j, k in np.where(np.diff(np.r_[0, ~ok, 0]))[0].reshape(-1, 2)
        if k - j >= 4
    ]
    alt = grid(h, x, z)
    record.update(
        samples=len(t),
        snowNearby=int(ok.sum()),
        reviewMeters=spans,
        drop=round(alt[0] - alt[-1]),
    )
    angles = np.rad2deg(np.arctan(grade))
    summary[key(r)] = dict(
        shape=shape,
        observation=ref["observation"],
        evidence="Named candidate"
        if any(c["match"] != "Parent run" for c in clips)
        else "Parent only"
        if clips
        else "Terrain only",
        width=[round(2 * k, 1) for k in [min(width), np.median(width), max(width)]],
        pitch=[round(float(k), 1) for k in np.percentile(angles, [50, 95])],
        length=round(length),
        peakAt=round(float(d[np.argmax(grade)])),
        polygon=bool(inside),
        treeBias=round(float(tree), 3),
        maxHeightChange=round(float(np.max(abs(alt - grid(base, x, z)))), 1),
        refs=ref.get("views")
        or [
            [c["id"], c["seconds"][0], c["seconds"][2]]
            if j == 0
            else [c["id"], c["seconds"][1]]
            for j, c in enumerate(clips[:2])
        ],
    )
assert len(summary) == 297
put("runs.json", runs)
put("audit.json", audit)
put("corridors.json", summary)
mask = Image.new("L", (4001, 4001))
draw = ImageDraw.Draw(mask)
for a in [a for _, a, _ in lines] + [r["p"] for r in runs]:
    draw.line([(2000 + x / 4, 2000 + z / 4) for x, z in a], 255, width=1)
Image.fromarray(
    np.minimum(distance_transform_edt(np.asarray(mask) == 0) * 4, 255).astype("uint8")
).save(p / "trails.png")
