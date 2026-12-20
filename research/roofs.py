import sys

from pathlib import Path
import json, numpy as np, shapely as sh, triangle
from PIL import Image
from scipy.ndimage import (
    median_filter,
    gaussian_filter,
    distance_transform_edt,
    map_coordinates,
)

root = Path("public")


def read(key):
    return json.load(open(root / (key + ".json")))


grids = []
for key, x, z in [
    ("star", -50, -3260),
    ("creek", -3260, -770),
    ("village", -848, -3490),
    ("west", -3450, -1100),
]:
    a = np.load(f"survey/{key}dtm.npy")
    b = np.load(f"survey/{key}dsm.npy")
    n = len(a) // 2
    grids.append((x - n, z - n, a, median_filter(b, 3)))
    if key == "village":
        i, j = np.indices(a.shape)
        q, w = i + z - n, j + x - n
        coarse = map_coordinates(
            np.fromfile(root / "snow.bin", "<u2").reshape(1601, 1601) / 10,
            [800 + q / 10, 800 + w / 10],
            order=1,
        )
        border = np.minimum.reduce(
            [i, j, 2 * n - i, 2 * n - j, distance_transform_edt(a > 0)]
        )
        local = (gaussian_filter(a, 0.94) - coarse) * np.clip((border - 4) / 70, 0, 1)
        offset = np.clip(np.rint(local * 100) + 32768, 0, 65535).astype("uint16")
        Image.fromarray(
            np.stack(
                [offset // 256, offset % 256, np.clip((b - a) * 5, 0, 255)], 2
            ).astype("uint8")
        ).save(root / "village-lidar.png")
out = {}
names = []
homes = read("homes")
for idx, row in enumerate(read("buildings")):
    p = np.array(row[2])
    name = row[3] if len(row) > 3 else ""
    x, z = p.mean(axis=0)
    if any(np.hypot(h[6] - x, h[7] - z) < 1 for h in homes) or len(p) < 3:
        continue
    poly = sh.Polygon(p)
    if not poly.is_valid or poly.area < 55:
        continue
    for x0, z0, a, b in grids:
        u, v = np.rint(p - [x0, z0]).astype(int).T
        if min(u.min(), v.min()) < 1 or max(u.max(), v.max()) >= len(a) - 1:
            continue
        J, I = np.mgrid[v.min() : v.max() + 1, u.min() : u.max() + 1]
        inside = sh.contains_xy(poly.buffer(-1.5), I + x0, J + z0)
        yy = J[inside]
        xx = I[inside]
        if len(xx) < 18:
            continue
        ground = a[yy, xx]
        top = b[yy, xx]
        ht = top - ground
        keep = (ht > 2.9) & (ht < 53) & (ground > 0)
        if keep.mean() < 0.71:
            continue
        ground = ground[keep]
        top = top[keep]
        yy = yy[keep]
        xx = xx[keep]
        lo, med, hi = np.percentile(top, [32, 50, 88])
        base = np.median(ground)
        if med - base < 3.6 or hi - lo > 18 or np.median(np.abs(top - med)) > 4.5:
            continue
        eave = max(base + 3, min(max(lo, med - 1.65), med - 0.35))
        ceiling = min(hi + 1.15, med + 5.8)
        ring = np.array(poly.exterior.coords[:-1])
        L = len(ring)
        if min(np.linalg.norm(ring - np.roll(ring, 1, 0), axis=1)) < 0.08:
            continue
        mesh = triangle.triangulate(
            dict(
                vertices=ring,
                segments=np.stack([np.arange(L), np.roll(np.arange(L), -1)], 1),
            ),
            "pq15a8Q",
        )
        pts = mesh["vertices"]
        tris = mesh["triangles"]
        tris = tris[sh.contains_xy(poly, *pts[tris].mean(1).T)]
        from scipy.spatial import cKDTree

        dist, jj = cKDTree(np.stack([xx + x0, yy + z0], 1)).query(pts, k=7)
        height = np.clip(np.median(top[jj], axis=1), eave, ceiling)
        height = np.where(dist[:, 0] > 5, eave, height)
        verts = np.rint(
            np.column_stack([pts[:, 0] - x, height - eave, pts[:, 1] - z]) * 10
        ).astype(int)
        out[idx] = [
            round(float(eave - base), 1),
            verts.flatten().tolist(),
            tris.flatten().tolist(),
            mesh["segments"].flatten().tolist(),
        ]
        if name:
            names.append((name, round(eave - base, 1), round(ceiling - eave, 1)))
        break
json.dump(out, open(root / "roof-meshes.json", "w"), separators=(",", ":"))
print(len(out), len(names), sum(len(v[2]) // 3 for v in out.values()))
print(
    [
        i
        for i in names
        if any(
            n in i[0]
            for n in ["Legends", "Aspens", "Lodge", "Woodrun", "Suites", "Chateau"]
        )
    ][:24]
)
