#!/usr/bin/env python3
"""Train Pilot v3 (7 classes) with the Pilot v2 hyperparameters: yolov8n.pt start,
imgsz 640, batch 16, epochs 100, patience 20, seed 42.

    python train_pilot_v3.py --data ../datasets/food_waste_pilot_v3/data.yaml --pretrained D:/SLIIT/Research/yolov8n.pt
"""
import argparse
import shutil
from pathlib import Path


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", type=Path, required=True)
    ap.add_argument("--pretrained", default="yolov8n.pt")
    ap.add_argument("--project", type=Path, default=Path("../runs"))
    ap.add_argument("--name", default="food-waste-yolo-pilot-v3")
    ap.add_argument("--epochs", type=int, default=100)
    ap.add_argument("--batch", type=int, default=16)
    ap.add_argument("--workers", type=int, default=2)
    a = ap.parse_args()

    from ultralytics import YOLO
    model = YOLO(a.pretrained)
    model.train(data=str(a.data.resolve()), epochs=a.epochs, imgsz=640, batch=a.batch, patience=20,
                seed=42, deterministic=True, device=0, workers=a.workers,
                project=str(a.project.resolve()), name=a.name, exist_ok=True, plots=True)
    best = a.project.resolve() / a.name / "weights" / "best.pt"
    out = Path(__file__).resolve().parents[1] / "models" / f"{a.name}_best.pt"
    shutil.copy2(best, out)
    print(f"Copied {best} -> {out}")


if __name__ == "__main__":
    main()
