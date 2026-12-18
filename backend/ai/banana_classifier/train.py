"""Train a tiny MobileNetV2 (alpha=0.35) on the 3 banana classes.

Input  : dataset/train/<class>/*.jpg, dataset/val/<class>/*.jpg
Output : out/banana_mnv2.keras, out/labels.txt, out/training_curves.png, out/val_report.txt

Pixels are fed as float 0..255 and rescaled to [-1, 1] INSIDE the model, so the
exported TFLite model takes raw camera pixels with no extra preprocessing code.
Resizing is a plain squash (no crop) - do the same on the ESP32.
"""
import argparse
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import tensorflow as tf
from tensorflow import keras
from tensorflow.keras import layers

SEED = 42
VALID_SIZES = (96, 128, 160, 192, 224)  # sizes with pretrained alpha=0.35 weights


# ------------------------------------------------------------ augmentation ---
_rotate = layers.RandomRotation(0.06, fill_mode="reflect")      # about +-22 deg
_zoom = layers.RandomZoom((-0.15, 0.1), fill_mode="reflect")
_GAUSS = tf.constant([[1, 2, 1], [2, 4, 2], [1, 2, 1]], tf.float32) / 16.0


def _blur(img):
    k = tf.tile(_GAUSS[:, :, None, None], [1, 1, 3, 1])
    return tf.nn.depthwise_conv2d(img[None], k, [1, 1, 1, 1], "SAME")[0]


def augment(img, label):
    """Simulate a dim, noisy ESP32-CAM view inside a bin. Training only."""
    img = tf.image.random_flip_left_right(img)
    img = tf.image.random_flip_up_down(img)          # waste lands in any orientation
    img = _rotate(img, training=True)
    img = _zoom(img, training=True)
    img = img * tf.random.uniform([], 0.35, 1.15)                    # dim <-> normal light
    img = img * tf.random.uniform([1, 1, 3], 0.9, 1.1)               # white-balance cast
    img = tf.image.random_contrast(img, 0.7, 1.3)
    img = tf.cond(tf.random.uniform([]) < 0.3, lambda: _blur(img), lambda: img)  # slight blur
    img += tf.random.normal(tf.shape(img), stddev=tf.random.uniform([], 0.0, 10.0))  # sensor noise
    return tf.clip_by_value(img, 0.0, 255.0), label


def load(split_dir, size, batch, train):
    ds = keras.utils.image_dataset_from_directory(
        split_dir, image_size=(size, size), batch_size=None, label_mode="int",
        shuffle=train, seed=SEED, interpolation="bilinear")
    names = ds.class_names
    ds = ds.map(lambda x, y: (tf.cast(x, tf.float32), y), num_parallel_calls=tf.data.AUTOTUNE)
    if train:
        ds = ds.shuffle(512, seed=SEED).map(augment, num_parallel_calls=tf.data.AUTOTUNE)
    return ds.batch(batch).prefetch(tf.data.AUTOTUNE), names


# ------------------------------------------------------------------- model ---
def build_model(size, n_classes, alpha):
    base = keras.applications.MobileNetV2(input_shape=(size, size, 3), alpha=alpha,
                                          include_top=False, weights="imagenet")
    base.trainable = False
    inp = keras.Input((size, size, 3))
    x = layers.Rescaling(1 / 127.5, offset=-1)(inp)
    x = base(x, training=False)
    x = layers.GlobalAveragePooling2D()(x)
    x = layers.Dropout(0.3)(x)
    out = layers.Dense(n_classes, activation="softmax")(x)
    return keras.Model(inp, out), base


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", type=Path, default=Path("dataset"))
    ap.add_argument("--out", type=Path, default=Path("out"))
    ap.add_argument("--size", type=int, default=96, choices=VALID_SIZES)
    ap.add_argument("--alpha", type=float, default=0.35)
    ap.add_argument("--batch", type=int, default=16)
    ap.add_argument("--epochs-head", type=int, default=15)
    ap.add_argument("--epochs-ft", type=int, default=25)
    ap.add_argument("--unfreeze", type=int, default=40, help="last N backbone layers to fine-tune")
    a = ap.parse_args()
    a.out.mkdir(parents=True, exist_ok=True)
    keras.utils.set_random_seed(SEED)

    train_ds, names = load(a.data / "train", a.size, a.batch, True)
    val_ds, vnames = load(a.data / "val", a.size, a.batch, False)
    assert names == vnames, (names, vnames)
    (a.out / "labels.txt").write_text("\n".join(names))
    print("classes (output order):", names)

    model, base = build_model(a.size, len(names), a.alpha)
    cbs = [keras.callbacks.EarlyStopping(monitor="val_loss", patience=6, restore_best_weights=True),
           keras.callbacks.ReduceLROnPlateau(monitor="val_loss", factor=0.3, patience=3, min_lr=1e-6)]

    model.compile(keras.optimizers.Adam(1e-3), "sparse_categorical_crossentropy", metrics=["accuracy"])
    h1 = model.fit(train_ds, validation_data=val_ds, epochs=a.epochs_head, callbacks=cbs)

    base.trainable = True
    for layer in base.layers[:-a.unfreeze]:
        layer.trainable = False
    for layer in base.layers:                       # keep BatchNorm statistics fixed
        if isinstance(layer, layers.BatchNormalization):
            layer.trainable = False
    model.compile(keras.optimizers.Adam(1e-4), "sparse_categorical_crossentropy", metrics=["accuracy"])
    h2 = model.fit(train_ds, validation_data=val_ds, epochs=a.epochs_ft, callbacks=cbs)

    hist = {k: h1.history[k] + h2.history[k] for k in h1.history}
    fig, ax = plt.subplots(1, 2, figsize=(11, 4))
    for i, (m, t) in enumerate([("accuracy", "Accuracy"), ("loss", "Loss")]):
        ax[i].plot(hist[m], label="train")
        ax[i].plot(hist["val_" + m], label="val")
        ax[i].axvline(len(h1.history[m]) - 0.5, ls="--", c="gray", label="fine-tune starts")
        ax[i].set_title(t); ax[i].set_xlabel("epoch"); ax[i].legend()
    fig.tight_layout(); fig.savefig(a.out / "training_curves.png", dpi=130)

    y_true = np.concatenate([y.numpy() for _, y in val_ds])
    y_pred = np.argmax(model.predict(val_ds, verbose=0), axis=1)
    cm = np.zeros((len(names),) * 2, int)
    for t, p in zip(y_true, y_pred):
        cm[t, p] += 1
    acc = float((y_true == y_pred).mean())
    report = f"val accuracy: {acc:.4f} ({len(y_true)} images)\nclasses: {names}\nconfusion (rows=true):\n{cm}\n"
    print(report)
    (a.out / "val_report.txt").write_text(report)

    model.save(a.out / "banana_mnv2.keras")
    print("saved", a.out / "banana_mnv2.keras")


if __name__ == "__main__":
    main()
