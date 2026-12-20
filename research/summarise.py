import collections
import json
import os
import pathlib
import re

import numpy as np

p = pathlib.Path("public")
runs = json.load(open(p / "footage.json"))
routes = json.load(open(p / "runs.json"))
ids = list(dict.fromkeys(c["id"] for r in runs for c in r["clips"]))
index = {}
for i in ids:
    file = pathlib.Path(os.environ["SKISIM_RESULTS"]) / (i + ".npz")
    if not file.exists():
        continue
    with np.load(file) as a:
        t = a["t"]
        x = a["x"].astype(np.float32)
    assert np.all(np.diff(t) >= 0) and np.isfinite(x).all() and len(x) == len(t)
    t = t - t[0]
    ok = (
        (x[:, 9] > 0.59)
        & (x[:, 7] < 0.13)
        & (x[:, 4] < 0.15)
        & (x[:, 12] > 1)
        & (x[:, 12] < 40)
    )
    windows = np.floor(t / 4).astype(int)
    count = np.bincount(windows)

    def mean(col):
        return np.bincount(windows, weights=col) / np.maximum(1, count)

    cues = {}
    for label, j, threshold in [
        ("Trees", 0, 0.25),
        ("Buildings", 4, 0.075),
        ("Rock", 6, 0.035),
        ("Mountains", 5, 0.065),
        ("Fence", 8, 0.025),
        ("Sky", 3, 0.2),
    ]:
        score = mean(x[:, j])
        score[(mean(x[:, 9]) < 0.4) | (mean(x[:, 7]) > 0.19) | (count < 12)] = 0
        for k in np.argsort(-score):
            s = int(min(t[-1], k * 4 + 2))
            if score[k] < threshold:
                break
            if all(abs(s - a) > 7 for a in cues.values()):
                cues[label] = s
                break
    item = dict(
        frames=len(t), seconds=round(float(t[-1]), 2), cues=cues, usable=int(ok.sum())
    )
    if ok.any():
        item["woodedFraction"] = round(float((x[ok, 0] > 0.15).mean()), 3)
        item["edges"] = [round(float(np.median(x[ok, j])), 3) for j in [1, 2]]
        item["trees"] = round(float(np.median(x[ok, 0])), 3)
    index[i] = item
names = collections.defaultdict(set)
for r in runs:
    for c in r["clips"]:
        names[c["id"]].add(r["name"])
adjust = {}


def norm(a):
    return re.sub("[^a-z0-9]", "", a.lower())


for r, route in zip(runs, routes):
    assert route["name"] == r["name"]
    if route.get("near") or route.get("approx"):
        continue
    choices = {}
    for c in r["clips"]:
        i = c["id"]
        a = index.get(i)
        if not a or a["seconds"] < 22 or a["usable"] < max(300, a["frames"] * 0.32):
            continue
        if (
            c["match"] != "Title"
            or norm(r["name"]) not in norm(c["title"])
            or len(names[i]) > 1
        ):
            continue
        choices[c["by"]] = (i, a["woodedFraction"])
    if len(choices) < 2:
        continue
    vals = list(choices.values())
    scores = [v for i, v in vals]
    if max(scores) - min(scores) > 0.3:
        continue
    amount = float(np.median(scores))
    if amount < 0.16 or amount > 0.53:
        adjust[r["name"]] = [round(amount, 3), [i for i, v in vals]]
print(
    len(index),
    sum(a["frames"] for a in index.values()),
    round(sum(a["seconds"] for a in index.values())),
    len(adjust),
    list(adjust)[:35],
)
if len(index) != len(ids):
    raise SystemExit("Incomplete analysis")
json.dump(index, open(p / "vision.json", "w"), indent=1)
json.dump(adjust, open(p / "canopy-evidence.json", "w"), indent=1)
