# Banana 3-class classifier (ESP32-CAM prototype)

Classes: `whole_banana`, `banana_flesh`, `banana_peels` (100 images each, 80 train / 20 val).
Model: MobileNetV2 alpha=0.35, 96x96 input, INT8 TFLite.

## Run in Google Colab (TensorFlow does not run on this PC's Python 3.14)

Upload this folder to Colab (or `!git clone` your repo), then run the cells in order.

```python
# 1. install
!pip -q install imagehash icrawler roboflow kaggle pyyaml
```
```python
# 2. keys (placeholders - paste your own; all optional, Bing needs none)
import os
os.environ["ROBOFLOW_API_KEY"] = "YOUR_ROBOFLOW_KEY"
os.environ["KAGGLE_USERNAME"]  = "YOUR_KAGGLE_USERNAME"
os.environ["KAGGLE_KEY"]       = "YOUR_KAGGLE_KEY"
```
```python
# 3. gather candidates + contact sheets (does NOT split yet)
%cd banana_classifier
!python download_dataset.py --stage fetch
```
Open `review/*.jpg`, note the bad file ids, delete them from `raw/<class>/`
(wrong object, peel + banana mixed, watermarked stock, etc.).
```python
# 4. pick exactly 100 per class and split 80/20
!python download_dataset.py --stage build
```
```python
# 5. train (writes out/banana_mnv2.keras, training_curves.png, val_report.txt)
!python train.py --size 96
```
```python
# 6. INT8 TFLite + C array for firmware (prints float vs int8 accuracy)
!python export_tflite.py
```

## Things to know
- Roboflow sources are empty by default; add real projects in `ROBOFLOW_SOURCES`
  (see the comment in `download_dataset.py`). The Kaggle slug was written from memory: check it.
- `banana_flesh` and `banana_peels` are the scarce classes: expect Bing to supply most of them.
  Bing's licence filter is not authoritative. Keep `raw/sources.csv` for provenance.
- Web photos are bright and well framed; the ESP32-CAM inside a bin is dim and noisy. Training
  augmentation simulates that, but **val accuracy on web images will overstate bin accuracy.**
  Capture 30-50 real photos per class from the actual bin and use them as your final test set.
- Firmware must resize the same way as training (plain squash to 96x96, RGB) and feed
  `pixel - 128` as int8 (confirm against the scale/zero_point `export_tflite.py` prints).
- Class output order is alphabetical (`banana_flesh, banana_peels, whole_banana`), see `out/labels.txt`.
