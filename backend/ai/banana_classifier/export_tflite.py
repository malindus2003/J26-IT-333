"""Convert the trained Keras model to a full-integer INT8 TFLite model for ESP32-CAM.

Input  : out/banana_mnv2.keras, dataset/train (calibration), dataset/val (check)
Output : out/banana_int8.tflite, out/banana_model_data.h (C array for firmware)

The model takes int8 input. Raw camera pixels are 0..255 (uint8); feed
    int8_input = pixel - 128        (when input scale ~1.0 and zero_point -128)
Always read the real scale/zero_point printed below instead of assuming.
"""
import argparse
from pathlib import Path

import numpy as np
import tensorflow as tf
from tensorflow import keras


def images(split_dir, size):
    ds = keras.utils.image_dataset_from_directory(
        split_dir, image_size=(size, size), batch_size=None, label_mode="int", shuffle=False)
    x = np.stack([im.numpy() for im, _ in ds]).astype(np.float32)
    y = np.array([l.numpy() for _, l in ds])
    return x, y


def to_c_array(data: bytes, name="g_banana_model"):
    body = ",".join(f"0x{b:02x}" for b in data)
    return (f"// {len(data)} bytes\nalignas(16) const unsigned char {name}[] = {{{body}}};\n"
            f"const unsigned int {name}_len = {len(data)};\n")


def run_tflite(path, x):
    it = tf.lite.Interpreter(model_path=str(path))
    it.allocate_tensors()
    inp, out = it.get_input_details()[0], it.get_output_details()[0]
    s, z = inp["quantization"]
    preds = []
    for im in x:
        q = np.clip(np.round(im / s + z), -128, 127).astype(np.int8)
        it.set_tensor(inp["index"], q[None])
        it.invoke()
        preds.append(int(np.argmax(it.get_tensor(out["index"])[0])))
    return np.array(preds), inp, out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", type=Path, default=Path("out/banana_mnv2.keras"))
    ap.add_argument("--data", type=Path, default=Path("dataset"))
    ap.add_argument("--out", type=Path, default=Path("out"))
    a = ap.parse_args()

    model = keras.models.load_model(a.model)
    size = model.input_shape[1]
    xt, _ = images(a.data / "train", size)
    xv, yv = images(a.data / "val", size)

    def rep():
        for im in xt:  # calibration on training images (0..255 float, like real input)
            yield [im[None]]

    conv = tf.lite.TFLiteConverter.from_keras_model(model)
    conv.optimizations = [tf.lite.Optimize.DEFAULT]
    conv.representative_dataset = rep
    conv.target_spec.supported_ops = [tf.lite.OpsSet.TFLITE_BUILTINS_INT8]
    conv.inference_input_type = tf.int8
    conv.inference_output_type = tf.int8
    tfl = conv.convert()

    path = a.out / "banana_int8.tflite"
    path.write_bytes(tfl)
    (a.out / "banana_model_data.h").write_text(to_c_array(tfl))

    float_acc = float((np.argmax(model.predict(xv, verbose=0), axis=1) == yv).mean())
    pred, inp, out = run_tflite(path, xv)
    int8_acc = float((pred == yv).mean())
    print(f"model size : {len(tfl) / 1024:.1f} KiB")
    print(f"input      : shape {inp['shape']} dtype {inp['dtype'].__name__} (scale, zero_point) = {inp['quantization']}")
    print(f"output     : dtype {out['dtype'].__name__} (scale, zero_point) = {out['quantization']}")
    print(f"val acc    : float {float_acc:.4f}  ->  int8 {int8_acc:.4f}  ({len(yv)} images)")
    print("labels     :", (a.out / "labels.txt").read_text().split("\n") if (a.out / "labels.txt").exists() else "?")


if __name__ == "__main__":
    main()
