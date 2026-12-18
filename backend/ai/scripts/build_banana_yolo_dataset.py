#!/usr/bin/env python3
"""
Build Pilot v3 (7 classes): Pilot v2 minus noodles and chicken, plus 2 banana classes.

    0 rice  1 kottu  2 whole_mango  3 mango_flesh  4 mango_peel     <- from Pilot v2
    5 whole_banana   boxes pseudo-labelled by a COCO YOLOv8 model (class 'banana'), from
                     the Kaggle 'fruits fresh and rotten' banana images. MACHINE LABELS:
                     review the previews before training.
    6 banana_peels   human-annotated boxes from the SDP2 Roboflow dataset ('Banana peel').

noodles and chicken are dropped, so v2 class IDs are re-numbered (see V2_TO_V3). Any v2
image that contains a dropped class is removed entirely.

Splits for the new banana images follow the project's leakage rule: images are clustered
by perceptual hash (near-identical scenes / bursts) and a whole cluster goes to ONE split.

Run (Colab / GPU not required for this step):
    python build_banana_yolo_dataset.py \
        --v2-dir food_waste_pilot_v2 --roboflow-dir rf_banana \
        --kaggle-dir kaggle_fruits --out food_waste_pilot_v3
"""
import argparse
import csv
import random
import shutil
import sys
from pathlib import Path

import imagehash
import numpy as np
import yaml
from PIL import Image, ImageDraw, ImageOps

V2_NAMES = {0: "rice", 1: "kottu", 2: "noodles", 3: "chicken",
            4: "whole_mango", 5: "mango_flesh", 6: "mango_peel"}
# Pilot v3 class map (7 classes). noodles and chicken are dropped for now, so IDs are
# re-numbered; the backend/UI read this map from the model, not from fixed IDs.
NAMES = {0: "rice", 1: "kottu", 2: "whole_mango", 3: "mango_flesh", 4: "mango_peel",
         5: "whole_banana", 6: "banana_peels"}
V2_TO_V3 = {0: 0, 1: 1, 4: 2, 5: 3, 6: 4}   # v2 id -> v3 id (2 and 3 have no entry = dropped)
WHOLE_ID, PEEL_ID = 5, 6
MAX_SIDE = 1280  # new banana images are downscaled to this (training uses 640 anyway)
IMG_EXT = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}
SEED = 42
COCO_BANANA = 46
PEEL_NAMES = {"banana peel", "banana_peel", "banana peels", "banana_peels"}
DUP_DISTANCE = 4       # phash Hamming distance: duplicate image
CLUSTER_DISTANCE = 12  # phash Hamming distance: same scene / burst -> same split


# ------------------------------------------------------------------ helpers --
def list_images(root: Path):
    return sorted(p for p in root.rglob("*") if p.suffix.lower() in IMG_EXT)


def load_rgb(path):
    try:
        return ImageOps.exif_transpose(Image.open(path)).convert("RGB")
    except Exception:
        return None


def read_labels(path: Path):
    rows = []
    if path.exists():
        for line in path.read_text().splitlines():
            p = line.split()
            if len(p) >= 5:
                rows.append((int(float(p[0])), *[float(v) for v in p[1:5]]))
    return rows


def yellow_share(img: Image.Image) -> float:
    hsv = np.array(img.resize((64, 64)).convert("HSV"))
    h, s, v = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    return float(((h >= 20) & (h <= 55) & (s > 70) & (v > 70)).mean())


def crop_norm(img, cx, cy, w, h):
    W, H = img.size
    return img.crop((max(0, int((cx - w / 2) * W)), max(0, int((cy - h / 2) * H)),
                     min(W, int((cx + w / 2) * W)), min(H, int((cy + h / 2) * H))))


def is_dup(hash_, kept):
    return any(hash_ - k <= DUP_DISTANCE for k in kept)


# -------------------------------------------------------------- peel source --
def collect_peels(rf_dir: Path, min_yellow: float, max_images: int, rng):
    """Human-annotated peel boxes. Boxes on empty background (almost no yellow) are
    dropped; images with no remaining box are skipped; near-duplicates are removed."""
    meta = yaml.safe_load((rf_dir / "data.yaml").read_text())
    names = meta["names"]
    names = {int(k): v for k, v in names.items()} if isinstance(names, dict) else dict(enumerate(names))
    peel_ids = {i for i, n in names.items() if str(n).strip().lower() in PEEL_NAMES}
    if not peel_ids:
        sys.exit(f"No peel class found in {rf_dir / 'data.yaml'} names: {names}")

    files = list_images(rf_dir)
    rng.shuffle(files)
    items, kept_hashes, stats = [], [], {"no_label": 0, "empty_boxes": 0, "dup": 0}
    for p in files:
        labels = [b for b in read_labels(p.parent.parent / "labels" / (p.stem + ".txt")) if b[0] in peel_ids]
        img = load_rgb(p)
        if img is None or not labels:
            stats["no_label"] += 1
            continue
        good = [(PEEL_ID, cx, cy, w, h) for _, cx, cy, w, h in labels
                if w * h >= 0.01 and yellow_share(crop_norm(img, cx, cy, w, h)) >= min_yellow]
        if not good:
            stats["empty_boxes"] += 1
            continue
        h_ = imagehash.phash(img)
        if is_dup(h_, kept_hashes):
            stats["dup"] += 1
            continue
        kept_hashes.append(h_)
        items.append({"img": img, "cls": PEEL_ID, "boxes": good, "hash": h_, "source": p.name,
                      "origin": "roboflow-human"})
        if len(items) >= max_images:
            break
    print(f"[peels] kept {len(items)} images (skipped: {stats})")
    return items


# -------------------------------------------------------------- whole source --
def collect_whole(kaggle_dir: Path, coco_weights: str, conf: float, max_images: int, rng):
    """Pseudo-labels: run a COCO-pretrained YOLO and keep its 'banana' boxes."""
    from ultralytics import YOLO
    files = [p for p in list_images(kaggle_dir)
             if {x.lower() for x in p.relative_to(kaggle_dir).parts[:-1]} & {"freshbanana", "rottenbanana"}]
    rng.shuffle(files)
    files = files[: max_images * 3]
    model = YOLO(coco_weights)
    items, kept_hashes, no_det, dup = [], [], 0, 0
    for p in files:
        img = load_rgb(p)
        if img is None:
            continue
        res = model.predict(img, conf=conf, classes=[COCO_BANANA], verbose=False)[0]
        boxes = [(WHOLE_ID, *b) for b in res.boxes.xywhn.tolist()] if len(res.boxes) else []
        if not boxes:
            no_det += 1
            continue
        h_ = imagehash.phash(img)
        if is_dup(h_, kept_hashes):
            dup += 1
            continue
        kept_hashes.append(h_)
        items.append({"img": img, "cls": WHOLE_ID, "boxes": boxes, "hash": h_, "source": p.name,
                      "origin": "coco-yolov8-pseudo"})
        if len(items) >= max_images:
            break
    print(f"[whole] kept {len(items)} images (no detection: {no_det}, duplicates: {dup})")
    return items


# -------------------------------------------------------------------- split --
def split_clusters(items, rng, val_frac=0.15, test_frac=0.15):
    """Whole scene clusters go to one split (no near-duplicate leakage)."""
    clusters = []
    for it in items:
        for cl in clusters:
            if it["hash"] - cl[0]["hash"] <= CLUSTER_DISTANCE:
                cl.append(it)
                break
        else:
            clusters.append([it])
    rng.shuffle(clusters)
    n = len(items)
    quota = {"test": round(n * test_frac), "val": round(n * val_frac)}
    counts = {"test": 0, "val": 0, "train": 0}
    for cl in clusters:
        for split in ("test", "val"):
            if counts[split] < quota[split] and counts[split] + len(cl) <= quota[split] * 1.5:
                break
        else:
            split = "train"
        for it in cl:
            it["split"] = split
        counts[split] += len(cl)
    return counts, len(clusters)


# ------------------------------------------------------------------- output --
def write_items(items, out: Path, prefix: str, manifest):
    for i, it in enumerate(items):
        stem = f"{prefix}_{i:04d}"
        s = it["split"]
        im = it["img"].copy()
        im.thumbnail((MAX_SIDE, MAX_SIDE))   # boxes are normalised, so labels stay valid
        im.save(out / "images" / s / f"{stem}.jpg", quality=95)
        (out / "labels" / s / f"{stem}.txt").write_text(
            "\n".join(f"{c} {cx:.6f} {cy:.6f} {w:.6f} {h:.6f}" for c, cx, cy, w, h in it["boxes"]) + "\n")
        manifest.append([f"{stem}.jpg", s, NAMES[it["cls"]], it["source"], it["origin"], len(it["boxes"])])


def preview_sheets(items, out: Path, label, per_page=24, cols=6, thumb=256):
    d = out / "_preview"
    d.mkdir(exist_ok=True)
    for page in range(0, len(items), per_page):
        chunk = items[page:page + per_page]
        rows = -(-len(chunk) // cols)
        sheet = Image.new("RGB", (cols * thumb, rows * thumb), "white")
        for k, it in enumerate(chunk):
            im = it["img"].copy()
            dr = ImageDraw.Draw(im)
            W, H = im.size
            for _, cx, cy, w, h in it["boxes"]:
                dr.rectangle([(cx - w / 2) * W, (cy - h / 2) * H, (cx + w / 2) * W, (cy + h / 2) * H],
                             outline="magenta", width=max(3, W // 150))
            sheet.paste(ImageOps.fit(im, (thumb, thumb)), ((k % cols) * thumb, (k // cols) * thumb))
        sheet.save(d / f"{label}_p{page // per_page + 1}.jpg", quality=85)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--v2-dir", type=Path, required=True, help="food_waste_pilot_v2 (images/, labels/, data.yaml)")
    ap.add_argument("--roboflow-dir", type=Path, required=True, help="Roboflow YOLO export with 'Banana peel' boxes")
    ap.add_argument("--kaggle-dir", type=Path, help="extracted Kaggle fruits fresh/rotten dataset")
    ap.add_argument("--no-whole", action="store_true", help="skip whole_banana (peels only)")
    ap.add_argument("--coco-weights", default="yolov8n.pt")
    ap.add_argument("--coco-conf", type=float, default=0.5)
    ap.add_argument("--max-peel-images", type=int, default=150)
    ap.add_argument("--max-whole-images", type=int, default=80)
    ap.add_argument("--min-yellow", type=float, default=0.04)
    ap.add_argument("--out", type=Path, default=Path("food_waste_pilot_v3"))
    a = ap.parse_args()

    v2_meta = yaml.safe_load((a.v2_dir / "data.yaml").read_text())
    v2_names = {int(k): v for k, v in v2_meta["names"].items()}
    if v2_names != V2_NAMES:
        sys.exit(f"Pilot v2 data.yaml classes {v2_names} differ from expected {V2_NAMES}")

    rng = random.Random(SEED)
    peels = collect_peels(a.roboflow_dir, a.min_yellow, a.max_peel_images, rng)
    wholes = []
    if not a.no_whole:
        if not a.kaggle_dir:
            sys.exit("--kaggle-dir is required unless --no-whole is given")
        wholes = collect_whole(a.kaggle_dir, a.coco_weights, a.coco_conf, a.max_whole_images, rng)
    for label, items in (("peels", peels), ("whole", wholes)):
        if items:
            counts, n_clusters = split_clusters(items, rng)
            print(f"[{label}] {len(items)} images in {n_clusters} scene clusters -> {counts}")
            if counts["test"] == 0 or counts["val"] == 0:
                print(f"WARNING: [{label}] has an empty val or test split (too few distinct scenes)")

    if a.out.exists():
        shutil.rmtree(a.out)
    for kind in ("images", "labels"):
        for s in ("train", "val", "test"):
            (a.out / kind / s).mkdir(parents=True)

    manifest = []
    dropped = {"train": 0, "val": 0, "test": 0}
    for s in ("train", "val", "test"):  # carry Pilot v2 over, re-numbering IDs, minus noodles/chicken
        for img in list_images(a.v2_dir / "images" / s):
            rows = read_labels(a.v2_dir / "labels" / s / (img.stem + ".txt"))
            if not rows or any(r[0] not in V2_TO_V3 for r in rows):
                # An image containing a dropped class is removed entirely: leaving its
                # noodles/chicken unlabeled would teach the model they are background.
                dropped[s] += 1
                continue
            shutil.copy2(img, a.out / "images" / s / img.name)
            (a.out / "labels" / s / (img.stem + ".txt")).write_text(
                "\n".join(f"{V2_TO_V3[c]} {cx:.6f} {cy:.6f} {w:.6f} {h:.6f}" for c, cx, cy, w, h in rows) + "\n")
            manifest.append([img.name, s, "pilot_v2", img.name, "pilot-v2-approved", len(rows)])
    print(f"[pilot v2] removed images containing noodles/chicken: {dropped}")
    write_items(peels, a.out, "banana_peel_rf", manifest)
    write_items(wholes, a.out, "banana_whole_kg", manifest)
    preview_sheets(peels, a.out, "banana_peels")
    preview_sheets(wholes, a.out, "whole_banana")

    (a.out / "data.yaml").write_text(yaml.safe_dump(
        {"path": str(a.out.resolve()), "train": "images/train", "val": "images/val",
         "test": "images/test", "nc": len(NAMES), "names": NAMES}, sort_keys=False))
    with open(a.out / "DATASET_MANIFEST_V3.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["file", "split", "source_set", "original", "label_origin", "n_boxes"])
        w.writerows(manifest)

    print("\nImages / boxes per split:")
    for s in ("train", "val", "test"):
        counts = {n: 0 for n in NAMES.values()}
        n_img = len(list(( a.out / "images" / s).iterdir()))
        for lab in (a.out / "labels" / s).glob("*.txt"):
            for c, *_ in read_labels(lab):
                counts[NAMES[c]] += 1
        print(f"  {s:5s} {n_img:4d} images  " + "  ".join(f"{k}={v}" for k, v in counts.items() if v))
    print(f"\nDataset written to {a.out.resolve()}\nReview {a.out / '_preview'} before training "
          "(whole_banana boxes are machine-generated).")


if __name__ == "__main__":
    main()
