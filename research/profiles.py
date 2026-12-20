from pathlib import Path
import json, numpy as np, re, collections
from PIL import Image
from scipy.ndimage import map_coordinates, gaussian_filter1d

root = Path(".")
p = root / "public"
runs = json.load(open(p / "runs.json"))
rows = set(json.load(open("research/profile-routes.json")))
assert len(rows) == 148
h = np.fromfile(p / "snow.bin", "<u2").reshape(1601, 1601) / 10
forest = np.array(Image.open(p / "relief.webp"))[:, :, 2] / 255


def grid(arr, x, z):
    return map_coordinates(arr, [800 + z / 10, 800 + x / 10], order=1, mode="nearest")


out = {}
labels = collections.Counter()
for r in runs:
    if r["m"] + "/" + r["name"] not in rows:
        continue
    name = r["name"]
    pts = np.array(r["p"])
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
    d = np.arange(0, s[-1] + 40, 40)
    q = np.minimum(d, s[-1])

    def path(offset):
        return np.array([np.interp(q + offset, s, a) for a in pts.T])

    x, z = path(0)
    v = path(15) - path(-15)
    v /= np.maximum(0.001, np.linalg.norm(v, axis=0))
    nx, nz = -v[1], v[0]
    hi = grid(h, x, z)
    grade = (grid(h, *path(-20)) - grid(h, *path(20))) / np.maximum(
        1, np.minimum(q, 20) + np.minimum(s[-1] - q, 20)
    )
    cross = (grid(h, x + nx * 18, z + nz * 18) - grid(h, x - nx * 18, z - nz * 18)) / 36
    wood = (
        grid(forest, x + nx * 22, z + nz * 22) + grid(forest, x - nx * 22, z - nz * 22)
    ) * 0.5
    bend = np.linalg.norm(np.gradient(v, axis=1), axis=0)
    width = np.interp(q, np.arange(len(r["w"])) * 10, r["w"])
    level = r["d"]
    g = np.median(grade)
    w = np.median(width)
    trees = wood.mean()
    alpine = np.median(hi) > 1820
    if level == 5:
        style = "park"
    elif re.search(
        "Traverse|Road|Access|Bypass|Connector|Glacier Drive|Greenline|Expressway|Come-a-long|Crosscut|Frondola|Railway",
        name,
    ):
        style = "traverse"
    elif re.search(
        "Chute|Gun Barrels|Couloir|Rock Alley|Blow Hole|Spankys Ladder", name
    ):
        style = "chute"
    elif re.search(
        "Everglades|Emerald Forest|Enchanted Forest|Blowdown|Bear Paw", name
    ):
        style = "sparse"
    elif re.search("Rolls|Staircase|Slingshot|Stoker$|Wild Card", name):
        style = "rolling"
    elif re.search("Green Acres|School Yard|Bean Sprout", name):
        style = "learning"
    elif re.search("Race Centre|Downhill|^GS -", name):
        style = "race"
    elif re.search("Ridge|Encore Ridge", name):
        style = "shoulder"
    elif re.search("Bowl|Bassin|Grey Zone|Showcase$|Glacier$", name):
        style = "bowl"
    elif level <= 2 and g < 0.18 and np.median(abs(cross)) > 0.2:
        style = "traverse"
    elif alpine and level >= 3:
        style = "face"
    elif alpine:
        style = "shoulder"
    elif level >= 3:
        style = "steep" if g > 0.32 else "rolling"
    elif w >= 14 and g < 0.29:
        style = "boulevard"
    else:
        style = "piste"
    labels[style] += 1
    risk = np.clip(
        0.65 * (grade - 0.23) + 0.35 * bend + 0.16 * trees + 0.16 * (1 - width / 25),
        -0.14,
        0.52,
    )
    pace = np.clip(1.025 - 0.37 * risk, 0.84, 1.07)
    scale = np.clip(
        0.8 + 0.45 * np.abs(cross) + 0.52 * np.maximum(grade, 0) + 0.17 * wood,
        0.8,
        1.36,
    )
    profile = np.rint(np.stack([pace, scale], 1) * 100).astype(int).flatten().tolist()
    key = r["m"] + "/" + name
    assert key not in out
    out[key] = [
        style,
        round(float(np.clip(w, 4, 24)), 1),
        round(float(g), 3),
        round(float(trees), 3),
        profile,
    ]
print(len(out), labels)
(root / "profiles.js").write_text(
    "// 40 m samples. Schema and uncertainty in GEOGRAPHY.md.\nexport const profiles = "
    + json.dumps(out, separators=(",", ":")).replace('],"', '],\n"')
    + ";\n"
)
