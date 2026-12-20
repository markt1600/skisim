import json
import os
import pathlib
import subprocess
import sys
import time

import av
import numpy as np
import torch
from transformers import SegformerForSemanticSegmentation

torch.set_num_threads(2)
device = os.environ.get("SKISIM_GPU", "cuda:0")
model = (
    SegformerForSemanticSegmentation.from_pretrained(
        os.environ["SKISIM_MODEL"], local_files_only=True
    )
    .to(device)
    .half()
    .eval()
)
mean = torch.tensor([123.675, 116.28, 103.53], device=device).half()
std = torch.tensor([58.395, 57.12, 57.375], device=device).half()
root = pathlib.Path(os.environ["SKISIM_RESULTS"])
root.mkdir(exist_ok=True)
ids = list(
    dict.fromkeys(
        c["id"] for r in json.load(open("public/footage.json")) for c in r["clips"]
    )
)


@torch.inference_mode()
def batch(frames, prev):
    x = torch.from_numpy(np.stack(frames)).to(device).half()
    y = model(((x - mean) / std).permute(0, 3, 1, 2)).logits.argmax(1)
    tree = y == 4
    b, g, r = x[:, :, :, 2], x[:, :, :, 1], x[:, :, :, 0]
    snow = (
        (b > 105)
        & (g > 100)
        & (r > 80)
        & ((b - r).abs() < 88)
        & ((g - r).abs() < 56)
        & (r < b + 22)
    )
    gray = g[:, 80:120, 48:176]

    def frac(a):
        return a.float().mean((1, 2))

    features = [
        frac(tree),
        frac(tree[:, :, :18]),
        frac(tree[:, :, 38:]),
        frac(y == 2),
        frac((y == 1) | (y == 25)),
        frac(y == 16),
        frac(y == 34),
        frac(y == 12),
        frac(y == 32),
        frac(snow[:, 80:120, 48:176]),
        frac(gray),
        frac(gray.diff(dim=1).abs()),
        frac((g - torch.cat([prev if prev is not None else g[:1], g[:-1]])).abs()),
    ]
    return torch.stack(features, 1).cpu().numpy(), g[-1:].clone()


def process(p):
    start = time.time()
    with av.open(str(p)) as f:
        v = f.streams.video[0]
        times = sorted(
            float(pkt.pts * v.time_base) for pkt in f.demux(v) if pkt.pts is not None
        )
        if v.frames and len(times) != v.frames:
            raise ValueError("packet count mismatch")
        if (
            v.duration
            and abs(times[-1] - times[0] - float(v.duration * v.time_base)) > 1
        ):
            raise ValueError("duration mismatch")
    cmd = [
        "ffmpeg",
        "-nostdin",
        "-v",
        "error",
        "-xerror",
        "-threads",
        "5",
        "-i",
        str(p),
        "-map",
        "0:v:0",
        "-vf",
        "scale=224:128:flags=bilinear",
        "-fps_mode",
        "passthrough",
        "-pix_fmt",
        "rgb24",
        "-f",
        "rawvideo",
        "-",
    ]
    rows = []
    prev = None
    with subprocess.Popen(cmd, stdout=subprocess.PIPE) as ff:
        while data := ff.stdout.read(96 * 128 * 224 * 3):
            a, prev = batch(
                np.frombuffer(data, np.uint8).reshape(-1, 128, 224, 3), prev
            )
            rows.append(a)
        if ff.wait():
            raise ValueError("decoder error")
    x = np.concatenate(rows).astype("float16")
    if len(x) != len(times):
        raise ValueError((len(x), len(times)))
    tmp = root / (p.stem + ".fast.npz")
    np.savez(tmp, t=np.array(times), x=x)
    tmp.replace(root / (p.stem + ".npz"))
    print(
        "done",
        p.stem,
        len(times),
        round(times[-1], 2),
        round(time.time() - start, 2),
        flush=True,
    )


# Video files are private inputs and stay outside the project.
for directory in sys.argv[1:]:
    for p in pathlib.Path(directory).iterdir():
        if (
            p.stem in ids
            and p.suffix in [".webm", ".mp4", ".mkv"]
            and not (root / (p.stem + ".npz")).exists()
        ):
            try:
                process(p)
            except Exception as e:
                print("failed", p.stem, repr(e), flush=True)
missing = [i for i in ids if not (root / (i + ".npz")).exists()]
if missing:
    raise SystemExit(f"{len(missing)} missing or unreadable recordings")
