"""Collect, clean and split a 3-class banana dataset (100 images per class).

Classes : whole_banana, banana_flesh, banana_peels
Output  : dataset/train/<class>/ (80 each)  +  dataset/val/<class>/ (20 each)

Stages (run both with --stage all, or separately so you can review in between):
  fetch  Gather candidate images into raw/<class>/ from Roboflow -> Kaggle -> Bing.
         Duplicates / near-duplicates (perceptual hash) are dropped, also across classes.
         Writes contact sheets to review/ so you can eyeball them.
  build  Pick exactly --per-class images per class from raw/, split 80/20, write
         dataset/ and dataset/manifest.csv (source + original name for provenance).

Delete wrong images from raw/<class>/ after reviewing the contact sheets, then run
`--stage build`. Web-crawled images are NOT guaranteed to be correctly licensed or
correctly labelled: check licences before publishing anything.

API keys come from env vars: ROBOFLOW_API_KEY, and kaggle.json (or KAGGLE_USERNAME /
KAGGLE_KEY) for Kaggle. All three sources are optional; Bing needs no key.
"""
import argparse
import csv
import math
import os
import random
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import imagehash
from PIL import Image, ImageDraw, ImageOps

CLASSES = ["whole_banana", "banana_flesh", "banana_peels"]
IMG_EXT = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}
SEED = 42
DUP_DISTANCE = 4  # phash Hamming distance <= this counts as a duplicate

# ---------------------------------------------------------------- sources ---
# Bing queries (fallback / top-up). Peels and flesh are the scarce classes, so
# queries are written to match "waste" scenes.
BING_QUERIES = {
    "whole_banana": ["whole banana", "bunch of bananas", "ripe banana on table",
                     "banana in trash bin", "overripe banana"],
    "banana_flesh": ["peeled banana", "sliced banana", "cut banana pieces",
                     "half eaten banana", "banana slices on plate"],
    "banana_peels": ["banana peel", "banana peel in trash", "banana peel on ground",
                     "discarded banana skin", "banana peels waste"],
}

# Kaggle datasets: folder name (any path component, lower-case) -> our class.
# Slug is from memory: confirm it exists on kaggle.com before relying on it.
KAGGLE_SOURCES = [
    {"slug": "sriramr/fruits-fresh-and-rotten-for-classification",
     "folder_map": {"freshbanana": "whole_banana", "rottenbanana": "whole_banana"},
     "max_per_class": 40},   # cap: these are clean studio-style shots, keep them a minority
]

# Roboflow Universe projects. Left EMPTY on purpose: find projects on
# universe.roboflow.com (search "banana peel", "peeled banana"), check the licence,
# then add entries, e.g.
# {"workspace": "some-workspace", "project": "banana-peel", "version": 1,
#  "format": "yolov8",                      # detection -> boxes are cropped
#  "class_map": {"banana_peel": "banana_peels"}, "max_per_class": 60}
# Use "format": "folder" for classification projects (class_map = folder names).
ROBOFLOW_SOURCES = [
    # 449 images, classes "Banana" and "Banana peel", CC BY 4.0 (checked on its Universe page).
    # Its version number is not shown without logging in, so several are tried in order.
    {"workspace": "runeths-workspace", "project": "banana-wlons-v9i5b", "version": [1, 2, 3],
     "format": "yolov8",
     "class_map": {"Banana": "whole_banana", "Banana peel": "banana_peels"},
     "max_per_class": 150},   # peel-only in practice: the "Banana" class has no boxes
]


# ---------------------------------------------------------------- helpers ---
def load_rgb(src):
    try:
        img = src if isinstance(src, Image.Image) else Image.open(src)
        img = ImageOps.exif_transpose(img).convert("RGB")
    except Exception:
        return None
    return img if min(img.size) >= 64 else None


class Collector:
    """Saves images to raw/<class>/, rejecting (near-)duplicates and tracking counts."""

    def __init__(self, raw: Path):
        self.raw = raw
        self.hashes = []  # (phash, class)
        self.counts = {c: 0 for c in CLASSES}
        self.manifest = []  # (file, class, source, original)
        for c in CLASSES:  # resume: re-hash anything already in raw/
            (raw / c).mkdir(parents=True, exist_ok=True)
            for p in sorted((raw / c).iterdir()):
                img = load_rgb(p)
                if img is not None:
                    self.hashes.append((imagehash.phash(img), c))
                    self.counts[c] += 1

    def add(self, src, cls, source, original=""):
        img = load_rgb(src)
        if img is None:
            return False
        h = imagehash.phash(img)
        if any(h - o <= DUP_DISTANCE for o, _ in self.hashes):
            return False
        self.hashes.append((h, cls))
        name = f"{source}_{self.counts[cls]:04d}.jpg"
        img.save(self.raw / cls / name, quality=95)
        self.counts[cls] += 1
        self.manifest.append((f"{cls}/{name}", cls, source, original))
        return True


def walk_images(root: Path):
    for p in sorted(root.rglob("*")):
        if p.suffix.lower() in IMG_EXT:
            yield p


# ----------------------------------------------------------------- fetch ----
def fetch_roboflow(col, want, tmp):
    key = os.environ.get("ROBOFLOW_API_KEY")
    if not ROBOFLOW_SOURCES or not key:
        print("[roboflow] skipped (no sources configured or ROBOFLOW_API_KEY unset)")
        return
    from roboflow import Roboflow
    rf = Roboflow(api_key=key)
    for i, e in enumerate(ROBOFLOW_SOURCES):
        fmt = e.get("format", "yolov8")
        loc = tmp / f"rf_{i}"
        versions = e["version"] if isinstance(e["version"], list) else [e["version"]]
        proj = rf.workspace(e["workspace"]).project(e["project"])
        for v in versions:  # try each version number until one downloads
            try:
                proj.version(v).download(fmt, location=str(loc))
                print(f"[roboflow {e['project']}] using version {v}")
                break
            except Exception as ex:
                print(f"[roboflow {e['project']}] version {v} failed: {str(ex)[:80]}")
        else:
            print(f"[roboflow {e['project']}] no version could be downloaded, skipping")
            continue
        taken = {c: 0 for c in CLASSES}
        cmap = {k.lower(): v for k, v in e["class_map"].items()}
        cap = e.get("max_per_class", 60)
        if fmt == "folder":
            for p in walk_images(loc):
                cls = cmap.get(p.parent.name.lower())
                if cls and taken[cls] < cap and col.counts[cls] < want and col.add(p, cls, f"rf{i}", str(p.name)):
                    taken[cls] += 1
        else:  # YOLO txt labels -> crop each box of a mapped class
            import yaml
            names = yaml.safe_load((loc / "data.yaml").read_text())["names"]
            for p in walk_images(loc):
                lab = p.parent.parent / "labels" / (p.stem + ".txt")
                img = load_rgb(p)
                if img is None or not lab.exists():
                    continue
                W, H = img.size
                for line in lab.read_text().splitlines():
                    parts = line.split()
                    cls = cmap.get(str(names[int(parts[0])]).lower())
                    if not cls or taken[cls] >= cap or col.counts[cls] >= want:
                        continue
                    cx, cy, w, h = (float(v) for v in parts[1:5])
                    pad = 0.1
                    x0, x1 = max(0, (cx - w * (0.5 + pad)) * W), min(W, (cx + w * (0.5 + pad)) * W)
                    y0, y1 = max(0, (cy - h * (0.5 + pad)) * H), min(H, (cy + h * (0.5 + pad)) * H)
                    if col.add(img.crop((int(x0), int(y0), int(x1), int(y1))), cls, f"rf{i}", p.name):
                        taken[cls] += 1
        print(f"[roboflow {e['project']}] added {taken}")


def fetch_kaggle(col, want, tmp):
    for i, e in enumerate(KAGGLE_SOURCES):
        dst = tmp / f"kg_{i}"
        try:
            subprocess.run(["kaggle", "datasets", "download", "-d", e["slug"], "-p", str(dst), "--unzip"],
                           check=True)
        except Exception as ex:
            print(f"[kaggle {e['slug']}] skipped: {ex}")
            continue
        taken = {c: 0 for c in CLASSES}
        files = list(walk_images(dst))
        random.Random(SEED).shuffle(files)
        for p in files:
            parts = {x.lower() for x in p.relative_to(dst).parts[:-1]}
            for folder, cls in e["folder_map"].items():
                if folder in parts and taken[cls] < e["max_per_class"] and col.counts[cls] < want:
                    if col.add(p, cls, f"kg{i}", p.name):
                        taken[cls] += 1
                    break
        print(f"[kaggle {e['slug']}] added {taken}")


def fetch_bing(col, want, tmp, license_filter):
    from icrawler.builtin import BingImageCrawler
    for cls in CLASSES:
        need = want - col.counts[cls]
        if need <= 0:
            continue
        queries = BING_QUERIES[cls]
        per_q = math.ceil(need * 1.6 / len(queries))  # oversample: many get rejected
        for qi, q in enumerate(queries):
            if col.counts[cls] >= want:
                break
            d = tmp / f"bing_{cls}_{qi}"
            crawler = BingImageCrawler(storage={"root_dir": str(d)}, feeder_threads=1,
                                       parser_threads=1, downloader_threads=4)
            filters = {"license": license_filter} if license_filter else None
            crawler.crawl(keyword=q, max_num=per_q, filters=filters)
            for p in walk_images(d):
                if col.counts[cls] >= want:
                    break
                col.add(p, cls, "bing", f"{q}|{p.name}")
        print(f"[bing] {cls}: {col.counts[cls]} candidates")


def contact_sheets(raw: Path, out: Path, per_page=48, cols=8, thumb=112):
    out.mkdir(parents=True, exist_ok=True)
    for cls in CLASSES:
        files = sorted(p for p in (raw / cls).iterdir() if p.suffix.lower() in IMG_EXT)
        for page in range(math.ceil(len(files) / per_page)):
            chunk = files[page * per_page:(page + 1) * per_page]
            rows = math.ceil(len(chunk) / cols)
            sheet = Image.new("RGB", (cols * thumb, rows * (thumb + 14)), "white")
            dr = ImageDraw.Draw(sheet)
            for k, p in enumerate(chunk):
                im = ImageOps.fit(load_rgb(p), (thumb, thumb))
                x, y = (k % cols) * thumb, (k // cols) * (thumb + 14)
                sheet.paste(im, (x, y))
                dr.text((x + 2, y + thumb), p.stem[-9:], fill="black")
            sheet.save(out / f"{cls}_p{page + 1}.jpg", quality=85)
    print(f"Contact sheets written to {out}. Delete bad files from raw/<class>/ then run --stage build.")


# ----------------------------------------------------------------- build ----
def build(raw: Path, out: Path, per_class: int, train_frac: float, allow_short: bool):
    rng = random.Random(SEED)
    short = {}
    picks = {}
    for cls in CLASSES:
        files = sorted(p for p in (raw / cls).iterdir() if p.suffix.lower() in IMG_EXT)
        rng.shuffle(files)
        if len(files) < per_class:
            short[cls] = len(files)
        picks[cls] = files[:per_class]
    if short and not allow_short:
        sys.exit(f"Not enough images after cleaning: {short} (need {per_class} each). "
                 "Add Roboflow/Kaggle sources or raise --candidates, or pass --allow-short.")
    if out.exists():
        shutil.rmtree(out)
    rows = []
    for cls, files in picks.items():
        for i, p in enumerate(files):
            split = "train" if i < round(len(files) * train_frac) else "val"
            dst = out / split / cls
            dst.mkdir(parents=True, exist_ok=True)
            shutil.copy2(p, dst / p.name)
            rows.append((split, cls, p.name))
    with open(out / "manifest.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["split", "class", "file"])
        w.writerows(rows)
    for split in ("train", "val"):
        print(split, {c: len(list((out / split / c).glob("*"))) for c in CLASSES if (out / split / c).exists()})


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--stage", choices=["fetch", "build", "all"], default="all")
    ap.add_argument("--raw", type=Path, default=Path("raw"))
    ap.add_argument("--out", type=Path, default=Path("dataset"))
    ap.add_argument("--review", type=Path, default=Path("review"))
    ap.add_argument("--per-class", type=int, default=100)
    ap.add_argument("--candidates", type=int, default=180, help="images to gather per class before review")
    ap.add_argument("--train-frac", type=float, default=0.8)
    ap.add_argument("--bing-license", default="creativecommons",
                    help="Bing licence filter ('' to disable). Not authoritative: verify.")
    ap.add_argument("--bing", action="store_true", help="enable Bing fallback (off by default)")
    ap.add_argument("--allow-short", action="store_true")
    a = ap.parse_args()

    if a.stage in ("fetch", "all"):
        col = Collector(a.raw)
        with tempfile.TemporaryDirectory() as t:
            tmp = Path(t)
            fetch_roboflow(col, a.candidates, tmp)
            fetch_kaggle(col, a.candidates, tmp)
            if a.bing:
                fetch_bing(col, a.candidates, tmp, a.bing_license)
            else:
                print("[bing] off (use --bing to enable; results were unreliable and unlicensed)")
        with open(a.raw / "sources.csv", "a", newline="") as f:
            csv.writer(f).writerows(col.manifest)
        print("raw counts:", col.counts)
        contact_sheets(a.raw, a.review)
    if a.stage in ("build", "all"):
        build(a.raw, a.out, a.per_class, a.train_frac, a.allow_short)


if __name__ == "__main__":
    main()
