#!/usr/bin/env python3
"""
Build Pilot v4 (4 classes) from the Pilot v3 dataset plus new external rice / whole-mango data.

    0 rice  1 whole_mango  2 whole_banana  3 banana_peels

From Pilot v3: kottu, mango_flesh and mango_peel are dropped (any image that contains one of
them is removed entirely, so those objects never become silent "background"). Banana data and
the v3 splits are kept as they are.

External sources are Roboflow YOLO exports. Per source you choose which of its classes map to
a target class:

    --source "rice=rf_food_detect4:rice"
    --source "whole_mango=rf_fruits_veg:mango"
    --source "whole_mango=rf_fruits_tobeit:Mango"
    (several source classes: "whole_mango=PATH:Mango Fresh|Mango Rotten")

Safety rules for external images:
  * an image is skipped if it contains a rice / mango / banana box that is NOT mapped to the
    target (that object would be unlabeled for one of our classes)
  * tiny boxes are dropped, near-duplicates (perceptual hash) are removed, including against
    images already in the dataset
  * new images are clustered by perceptual hash and a whole cluster goes to ONE split
"""
import argparse
import csv
import random
import shutil
import sys
from pathlib import Path

import imagehash
import yaml

from build_banana_yolo_dataset import (CLUSTER_DISTANCE, SEED, is_dup, list_images, load_rgb,
                                       preview_sheets, read_labels, split_clusters)

V3_NAMES = {0: "rice", 1: "kottu", 2: "whole_mango", 3: "mango_flesh", 4: "mango_peel",
            5: "whole_banana", 6: "banana_peels"}
V3_TO_V4 = {0: 0, 2: 1, 5: 2, 6: 3}  # v3 id -> v4 id (kottu / flesh / mango_peel dropped)
NAMES = {0: "rice", 1: "whole_mango", 2: "whole_banana", 3: "banana_peels"}
TARGET_ID = {"rice": 0, "whole_mango": 1}
GUARD_WORDS = ("rice", "mango", "banana")
MAX_SIDE = 1280


def parse_source(spec: str):
    try:
        target, rest = spec.split("=", 1)
        path, names = rest.rsplit(":", 1)
    except ValueError:
        sys.exit(f"Bad --source '{spec}'. Use target=PATH:class1|class2")
    if target not in TARGET_ID:
        sys.exit(f"Unknown target '{target}', use one of {list(TARGET_ID)}")
    return target, Path(path), {n.strip().lower() for n in names.split("|") if n.strip()}


def collect_source(target, root: Path, wanted, max_images, min_box, rng, kept_hashes):
    meta = yaml.safe_load((root / "data.yaml").read_text())
    names = meta["names"]
    names = {int(k): v for k, v in names.items()} if isinstance(names, dict) else dict(enumerate(names))
    lower = {i: str(n).strip().lower() for i, n in names.items()}
    want_ids = {i for i, n in lower.items() if n in wanted}
    if not want_ids:
        sys.exit(f"None of {sorted(wanted)} found in {root / 'data.yaml'}. Classes there: {list(names.values())}")
    guard_ids = {i for i, n in lower.items() if i not in want_ids and any(w in n for w in GUARD_WORDS)}
    print(f"[{target}] {root.name}: using {[names[i] for i in want_ids]}; "
          f"skipping images that also contain {[names[i] for i in guard_ids] or 'nothing'}")

    files = list_images(root)
    rng.shuffle(files)
    items, stats = [], {"no_label": 0, "guard": 0, "tiny": 0, "dup": 0}
    for p in files:
        rows = read_labels(p.parent.parent / "labels" / (p.stem + ".txt"))
        if any(r[0] in guard_ids for r in rows):
            stats["guard"] += 1
            continue
        boxes = [(TARGET_ID[target], cx, cy, w, h) for c, cx, cy, w, h in rows if c in want_ids]
        if not boxes:
            stats["no_label"] += 1
            continue
        boxes = [b for b in boxes if b[3] * b[4] >= min_box]
        if not boxes:
            stats["tiny"] += 1
            continue
        img = load_rgb(p)
        if img is None:
            continue
        h_ = imagehash.phash(img)
        if is_dup(h_, kept_hashes):
            stats["dup"] += 1
            continue
        kept_hashes.append(h_)
        items.append({"img": img, "cls": TARGET_ID[target], "boxes": boxes, "hash": h_,
                      "source": f"{root.name}/{p.name}", "origin": "roboflow-human"})
        if len(items) >= max_images:
            break
    print(f"[{target}] {root.name}: kept {len(items)} images (skipped: {stats})")
    return items


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--v3-dir", type=Path, required=True)
    ap.add_argument("--source", action="append", default=[], help="target=PATH:class1|class2 (repeatable)")
    ap.add_argument("--max-per-source", type=int, default=150)
    ap.add_argument("--min-box", type=float, default=0.01, help="min box area as a fraction of the image")
    ap.add_argument("--out", type=Path, default=Path("food_waste_pilot_v4"))
    a = ap.parse_args()

    v3_names = {int(k): v for k, v in yaml.safe_load((a.v3_dir / "data.yaml").read_text())["names"].items()}
    if v3_names != V3_NAMES:
        sys.exit(f"{a.v3_dir}/data.yaml classes {v3_names} differ from expected {V3_NAMES}")
    rng = random.Random(SEED)

    if a.out.exists():
        shutil.rmtree(a.out)
    for kind in ("images", "labels"):
        for s in ("train", "val", "test"):
            (a.out / kind / s).mkdir(parents=True)

    manifest, kept_hashes, dropped = [], [], {"train": 0, "val": 0, "test": 0}
    for s in ("train", "val", "test"):
        for img_path in list_images(a.v3_dir / "images" / s):
            rows = read_labels(a.v3_dir / "labels" / s / (img_path.stem + ".txt"))
            if not rows or any(r[0] not in V3_TO_V4 for r in rows):
                dropped[s] += 1
                continue
            shutil.copy2(img_path, a.out / "images" / s / img_path.name)
            (a.out / "labels" / s / (img_path.stem + ".txt")).write_text(
                "\n".join(f"{V3_TO_V4[c]} {cx:.6f} {cy:.6f} {w:.6f} {h:.6f}" for c, cx, cy, w, h in rows) + "\n")
            im = load_rgb(img_path)
            if im is not None:
                kept_hashes.append(imagehash.phash(im))
            manifest.append([img_path.name, s, "pilot_v3", img_path.name, "carried-over", len(rows)])
    print(f"[pilot v3] removed images containing kottu / mango_flesh / mango_peel: {dropped}")

    by_target = {t: [] for t in TARGET_ID}
    for spec in a.source:
        target, root, wanted = parse_source(spec)
        by_target[target] += collect_source(target, root, wanted, a.max_per_source, a.min_box, rng, kept_hashes)

    for target, items in by_target.items():
        if not items:
            continue
        counts, n_clusters = split_clusters(items, rng)
        print(f"[{target}] {len(items)} new images in {n_clusters} scene clusters -> {counts}")
        for i, it in enumerate(items):
            stem = f"{target}_ext_{i:04d}"
            s = it["split"]
            im = it["img"].copy()
            im.thumbnail((MAX_SIDE, MAX_SIDE))
            im.save(a.out / "images" / s / f"{stem}.jpg", quality=95)
            (a.out / "labels" / s / f"{stem}.txt").write_text(
                "\n".join(f"{c} {cx:.6f} {cy:.6f} {w:.6f} {h:.6f}" for c, cx, cy, w, h in it["boxes"]) + "\n")
            manifest.append([f"{stem}.jpg", s, target, it["source"], it["origin"], len(it["boxes"])])
        preview_sheets(items, a.out, target)

    (a.out / "data.yaml").write_text(yaml.safe_dump(
        {"path": str(a.out.resolve()), "train": "images/train", "val": "images/val",
         "test": "images/test", "nc": len(NAMES), "names": NAMES}, sort_keys=False))
    with open(a.out / "DATASET_MANIFEST_V4.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["file", "split", "source_set", "original", "label_origin", "n_boxes"])
        w.writerows(manifest)

    print("\nImages / boxes per split:")
    for s in ("train", "val", "test"):
        counts = {n: 0 for n in NAMES.values()}
        n_img = len(list((a.out / "images" / s).iterdir()))
        for lab in (a.out / "labels" / s).glob("*.txt"):
            for c, *_ in read_labels(lab):
                counts[NAMES[c]] += 1
        print(f"  {s:5s} {n_img:4d} images  " + "  ".join(f"{k}={v}" for k, v in counts.items()))
    print(f"\nWritten to {a.out.resolve()}\nReview {a.out / '_preview'} before training.")


if __name__ == "__main__":
    main()
