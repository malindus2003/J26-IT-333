"""Map the Voxel51 food-waste dataset onto the project's 7 canonical classes.

Reads  datasets/voxel51_food_waste/samples.json
Writes datasets/voxel51_food_waste/class_mapping.csv   (one row per image x mapped class)
       datasets/voxel51_food_waste/class_mapping_summary.json

The Voxel51 labels are German canteen ingredients. Ingredient names are
image-level only (no boxes). Boxes/masks are machine-generated (YOLO-E) and
cover a different subset of labels, so `has_box` is recorded per row.
"""
import csv
import json
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "datasets" / "voxel51_food_waste"

# Voxel51 label -> (project class id, name, confidence of the mapping)
MAPPING = {
    "rice": (0, "rice", "direct"),
    "chicken": (3, "chicken", "direct"),
    "chicken-strips": (3, "chicken", "direct"),
    "egg-spaetzle)": (2, "noodles", "weak"),  # German egg noodles; look unlike stir-fried noodles
}
# Deliberately NOT mapped: bread-dumplings (not sliced bread), schnitzel/breaded
# fish (breaded meat, not the project's chicken class), potatoes, sauces, veg.
# kottu, whole_mango, mango_peel: no equivalent in this dataset.

CLASS_NAMES = {0: "rice", 1: "kottu", 2: "noodles", 3: "chicken", 4: "bread",
               5: "whole_mango", 6: "mango_peel"}


def main():
    samples = json.loads((ROOT / "samples.json").read_text(encoding="utf-8"))["samples"]
    rows = []
    for s in samples:
        boxes = defaultdict(int)
        for d in (s.get("yoloe_segmentation") or {}).get("detections", []):
            boxes[d["label"]] += 1
        seen = set()
        for label in s.get("ingredient_name") or []:
            if label in MAPPING and (label, s["filepath"]) not in seen:
                seen.add((label, s["filepath"]))
                cid, cname, conf = MAPPING[label]
                rows.append({
                    "filepath": s["filepath"], "split": s["split"],
                    "source_label": label, "class_id": cid, "class_name": cname,
                    "mapping_confidence": conf, "has_box": int(boxes.get(label, 0) > 0),
                    "n_boxes": boxes.get(label, 0),
                })
        # boxes with a mappable label but no ingredient entry
        for label, n in boxes.items():
            if label in MAPPING and (label, s["filepath"]) not in seen:
                cid, cname, conf = MAPPING[label]
                rows.append({
                    "filepath": s["filepath"], "split": s["split"],
                    "source_label": label, "class_id": cid, "class_name": cname,
                    "mapping_confidence": conf, "has_box": 1, "n_boxes": n,
                })

    with open(ROOT / "class_mapping.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)

    per_class = {}
    for cid, cname in CLASS_NAMES.items():
        r = [x for x in rows if x["class_id"] == cid]
        per_class[cname] = {
            "images": len({x["filepath"] for x in r}),
            "images_with_box": len({x["filepath"] for x in r if x["has_box"]}),
            "boxes": sum(x["n_boxes"] for x in r),
            "source_labels": sorted({x["source_label"] for x in r}),
        }
    (ROOT / "class_mapping_summary.json").write_text(
        json.dumps({"total_images": len(samples), "per_class": per_class}, indent=2),
        encoding="utf-8")
    print(json.dumps(per_class, indent=2))


if __name__ == "__main__":
    main()
