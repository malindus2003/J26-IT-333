#!/usr/bin/env python3
"""
Evaluate a Pilot v3 (9-class) checkpoint on the held-out test split and write a metrics
sidecar file next to the weights, which the backend reads for its provenance block.

    python eval_pilot_v3.py --weights food-waste-yolo-pilot-v3_best.pt --data food_waste_pilot_v3/data.yaml

Writes <weights>.metrics.json. Classes with 0 test instances are reported as UNASSESSED
(never as 0% or 100%), following the Pilot v2 reporting convention.
"""
import argparse
import json
from pathlib import Path

import yaml


def count_instances(data_yaml: Path, split: str, nc: int):
    meta = yaml.safe_load(data_yaml.read_text())
    root = Path(meta.get("path", data_yaml.parent))
    counts = [0] * nc
    for lab in (root / "labels" / split).glob("*.txt"):
        for line in lab.read_text().splitlines():
            if line.strip():
                counts[int(float(line.split()[0]))] += 1
    return counts


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--weights", type=Path, required=True)
    ap.add_argument("--data", type=Path, required=True)
    ap.add_argument("--imgsz", type=int, default=640)
    a = ap.parse_args()

    from ultralytics import YOLO
    model = YOLO(str(a.weights))
    names = {int(k): v for k, v in model.names.items()}
    result = {"checkpoint": a.weights.name, "dataset_config": str(a.data), "splits": {}}

    for split in ("val", "test"):
        inst = count_instances(a.data, split, len(names))
        r = model.val(data=str(a.data), split=split, imgsz=a.imgsz, verbose=False, plots=False)
        per_class, idx = {}, list(r.box.ap_class_index)
        for pos, cid in enumerate(idx):
            per_class[names[int(cid)]] = {
                "instances": inst[int(cid)],
                "precision": round(float(r.box.p[pos]), 4),
                "recall": round(float(r.box.r[pos]), 4),
                "mAP50": round(float(r.box.ap50[pos]), 4),
                "mAP50_95": round(float(r.box.ap[pos]), 4),
            }
        unassessed = [names[i] for i in names if inst[i] == 0]
        for u in unassessed:
            per_class[u] = {"instances": 0, "status": "UNASSESSED"}
        result["splits"][split] = {
            "images_note": "metrics over assessed classes only",
            "precision": round(float(r.box.mp), 4),
            "recall": round(float(r.box.mr), 4),
            "mAP50": round(float(r.box.map50), 4),
            "mAP50_95": round(float(r.box.map), 4),
            "unassessed_classes": unassessed,
            "per_class": per_class,
        }

    result["val_mAP50"] = result["splits"]["val"]["mAP50"]
    result["test_mAP50"] = result["splits"]["test"]["mAP50"]
    result["unassessed_classes"] = result["splits"]["test"]["unassessed_classes"]
    out = a.weights.with_suffix(".metrics.json")
    out.write_text(json.dumps(result, indent=2))
    print(json.dumps(result["splits"]["test"], indent=2))
    print(f"\nWrote {out}")


if __name__ == "__main__":
    main()
