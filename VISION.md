# Full-frame footage analysis

The [recording index](public/vision.json) covers all 617 distinct YouTube IDs in [the run catalogue](public/footage.json). Local video streams total 245,664 seconds, about 68.2 hours. The analysis processed 10,176,824 decoded frames. Images, videos, model weights and per-frame arrays stay out of the site and Git repository.

## What the numbers mean

Each video was decoded at its original frame cadence, resized to 224 × 128 RGB and classified with [NVIDIA SegFormer B0 trained on ADE20K](https://huggingface.co/nvidia/segformer-b0-finetuned-ade-512-512). The analysis compared decoded frame counts with available container counts and presentation timestamps, and checked clip lengths. Streams with read or decode failures were retried. The JSON seconds field gives the time of the last frame relative to the first. Container duration also includes the final frame interval.

The model estimates image area occupied by trees, sky, buildings, mountains, exposed rock, people and fences. Separate measurements cover lower-centre snow-like pixels, brightness, fine contrast and inter-frame change. Every frame was processed. The usable count of 6,708,766 is a second-stage filter for frames with motion, a snow-like foreground and limited obstruction from people or buildings.

The simulator links to 2,334 automatically selected feature candidates in 612 recordings. Four-second windows are ranked by average class area with a foreground check. A label can be wrong, especially for lift equipment, distant buildings, snow-covered cliffs and title cards. Five recordings had no qualifying cue. Earlier [preview checks](SAMPLES.md) remain separate. This is automated visual analysis with selected visual checks. It does not imply manual viewing of every frame or geographic registration of every scene.

## Changes to the simulation

* [Mountain Star access](https://www.youtube.com/watch?v=HBIdKSzf-Vk&t=18s) shows the green Mountain Access arrow on a two-rail fence. [The longer approach](https://www.youtube.com/watch?v=G3DauznGXa4&t=490s) shows the narrow rock cut, an opening between trunks and a fence return before Merlin’s. Distances are estimates.
* [Magic Castle](https://www.youtube.com/watch?v=Jyu8knzlcwc&t=98s) shows light walls, dark parapet caps and metal grating. The [slide exit](https://www.youtube.com/watch?v=Jyu8knzlcwc&t=233s) shows a green tube and a blue pad. The model approximates those shapes and colours.
* [Sunset Boulevard](https://www.youtube.com/watch?v=o_i0tQVl5qc&t=13s) shows patterned tree shadows on the bank. A separate full-cadence colour pass compared dark and bright snow in the same frame across o_i0tQVl5qc, bj3m0rCe4q8, VTRjla0t0n0, G3DauznGXa4 and IKbW7eCOrTQ. In high-contrast snow regions the median dark-to-bright RGB ratios ranged from (0.442, 0.528, 0.661) in strong blue shade to (0.731, 0.733, 0.736) in flatter light. These are camera-dependent references. The snow shader interpolates shadow colour, lets light through branch gaps and avoids subtracting the same direct light twice.
* [Forest evidence](public/canopy-evidence.json) lists the wooded-frame fraction and source IDs for 37 mapped routes. Each requires at least two distinct channels, an explicit title match, a unique catalogue association, at least 300 qualifying frames, at least 32% usable and a clip lasting at least 22 seconds. A wooded frame has over 15% tree area. Channel estimates must agree within 30 percentage points. Only medians below 16% or above 53% influence inferred vegetation near the run. Thinning applies only at higher elevations. Measured crowns over six metres, ski clearances and lift corridors retain priority.

Of 295 named trails, 198 have a title or description lead, 50 have only parent-run footage and 47 have none. Even a named match may follow several trails. No time fraction is treated as distance along a surveyed route. The remaining routes share the updated snow and lighting model. Trail alignments, building footprints and unobserved features retain their earlier uncertainty.

## Reproduce locally

Use Python 3.13 with NumPy 2.4.4, PyAV 18.0.0, PyTorch 2.11 with CUDA, Transformers 5.14.1 and FFmpeg on PATH. Set SKISIM_MODEL to a local copy of the checkpoint above and SKISIM_RESULTS to an existing private results directory outside the repository. Use video-only files named by YouTube ID with .mp4, .webm or .mkv extensions. Run from the repository root.

```sh
python research/analyse.py /path/to/videos
python research/summarise.py
npm test
```

The first command resumes from completed arrays. The second refuses to publish an incomplete index. Different decoder scaling, source encodings and GPU versions can slightly alter scores near thresholds. The production pass used both PyAV and FFmpeg decoding workers. The supplied script uses the FFmpeg path with strict decoding.

## Route-level review

The second pass added eleven recordings. The original analysis and the new recordings cover 617 videos in total. For the [route comparisons](CORRIDORS.md), samples were visually reviewed alongside per-frame scene data. The review uses 213 routes with a named candidate, 54 with only a parent-run reference and 30 without a matching clip. These counts include Mountain Star and the combined Peak to Creek route. Names, chapter labels and visibility vary. Even a named clip may not show the exact section. Additional searches were limited by public metadata rate limits. The video analysis does not reconstruct camera trajectories or measure slope angle.

Examples include [So Sweet](https://www.youtube.com/watch?v=aluxOidxe5M&t=390s), [Strawline](https://www.youtube.com/watch?v=awppLpqq2Vg&t=327s) and [Stephan's Chute](https://www.youtube.com/watch?v=UE7pCi2Ifpc&t=211s), which is also spelled Stefan's Chute in recordings. The corresponding widths and rock bands are modelling estimates. Open Ride settings → Run footage to check the sampled views.
