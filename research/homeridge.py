import json, numpy as np, math
from scipy.ndimage import map_coordinates

p = "public/"
plots = json.load(open(p + "homes.json"))
a = np.load("survey/stardtm.npy")
b = np.load("survey/stardsm.npy")
out = []
for cx, cz, angle, n, w, l, *_ in plots:
    yaw = angle + math.pi
    dx, dz = math.cos(yaw), -math.sin(yaw)
    group = []
    for j in range(n):
        off = (j - (n - 1) * 0.5) * l / n
        x = cx + dx * off
        z = cz + dz * off
        u, v = np.mgrid[-2.5:2.6:0.5, -w * 0.47 : w * 0.47 : 0.5]
        r = [z + u * dz + v * dx + 3820, x + u * dx - v * dz + 610]
        gr = map_coordinates(a, r, order=1)
        hi = map_coordinates(b, r, order=1)
        ht = hi - gr
        ok = (ht > 3) & (ht < 17) & (gr > 0)
        ridge = np.percentile(hi[ok], 80) - np.median(gr[ok]) if ok.mean() > 0.48 else 0
        depth = np.clip(0.5 * (ok.mean(0) > 0.5).sum(), 9, min(15, w * 0.93))
        group.append([round(float(ridge), 1), round(float(depth), 1)])
    out.append(group)
print(out)
json.dump(out, open(p + "home-ridges.json", "w"))
