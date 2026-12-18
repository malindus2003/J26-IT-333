"""
Build Offline Species-Matched Physical-Change, Mould & Spoilage Semantic Bank (MobileCLIP2-S0 FP32).
Computes symmetric condition embeddings FOR EVERY produce species so fresh vs defect comparisons
are 100% controlled for species pigment/shape (no cross-species CLIP bias):
  0: fresh_intact
  1: visible_mould
  2: necrotic_rot
  3: bruised_browning
  4: shriveled_wrinkled
"""

import os
import sys
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
if PROJECT_ROOT not in sys.path:
    sys.path.insert(0, PROJECT_ROOT)

from backend.scripts.build_semantic_produce_bank import SPECIES_VISUAL_PROMPTS

CONDITIONS = ["fresh_intact", "visible_mould", "necrotic_rot", "bruised_browning", "shriveled_wrinkled"]

# Strictly symmetric templates so species token weight cancels out across fresh vs defect
CONDITION_TEMPLATES = {
    "fresh_intact": [
        "a photo of fresh healthy clean {sp} in prime ripe condition with no rot or mold",
        "close-up photo of unblemished fresh firm {sp} without dark spots bruising or decay",
    ],
    "visible_mould": [
        "a photo of moldy spoiling {sp} covered with white grey or blue-green fungal fuzz mold",
        "close-up photo of rotting {sp} infected with fuzzy cottony powdery fungal mold growth",
    ],
    "necrotic_rot": [
        "a photo of rotten decaying {sp} with dark black sunken necrotic rot holes and mushy rot",
        "close-up photo of badly spoiled blackened {sp} with soft dark rot lesions and decay",
    ],
    "bruised_browning": [
        "a photo of bruised {sp} with soft brown discolored patches and dark rotten spots",
        "close-up photo of overripe spotted {sp} showing brown bruising blotches and browning peel",
    ],
    "shriveled_wrinkled": [
        "a photo of shriveled wrinkled wilted {sp} with dried creased desiccated soft skin",
        "close-up photo of aging wrinkled dehydrated {sp} showing puckered collapsed surface",
    ],
}

SPECIES_SYNONYMS = {
    "Lime": "lime or lemon",
    "Capsicum": "bell pepper capsicum",
    "Eggplant": "eggplant brinjal",
    "Red Onion": "red onion",
    "Green Chillies": "green chili peppers",
    "Green Beans": "green beans",
    "Passion Fruit": "passion fruit",
    "Dragon Fruit": "dragon fruit",
    "Bitter Gourd": "bitter gourd",
    "Snake Gourd": "snake gourd",
    "Ridge Gourd": "ridge gourd",
    "Gotukola": "green leafy greens gotukola",
    "Kankun": "water spinach leafy greens",
    "Mukunuwenna": "green leafy vegetables",
}


def encode_texts(texts, txt_sess, tok):
    all_ids = []
    for t in texts:
        enc = tok.encode(t)
        ids = enc.ids[:77]
        if len(ids) < 77:
            ids = ids + [0] * (77 - len(ids))
        all_ids.append(ids)
    arr = np.array(all_ids, dtype=np.int64)
    in_name = txt_sess.get_inputs()[0].name
    emb = txt_sess.run(None, {in_name: arr})[0]
    emb = emb / np.clip(np.linalg.norm(emb, axis=-1, keepdims=True), 1e-8, None)
    return emb.astype(np.float32)


def build_defect_bank(mc2_text_onnx: str, mc2_tokenizer_json: str, out_npz_path: str):
    so = ort.SessionOptions()
    so.intra_op_num_threads = 8
    so.inter_op_num_threads = 1
    txt_sess = ort.InferenceSession(mc2_text_onnx, sess_options=so, providers=["CPUExecutionProvider"])
    tok = Tokenizer.from_file(mc2_tokenizer_json)

    species_list = list(SPECIES_VISUAL_PROMPTS.keys())
    all_prompts = []
    for sp in species_list:
        sp_txt = SPECIES_SYNONYMS.get(sp, sp.lower())
        for cond in CONDITIONS:
            for tmpl in CONDITION_TEMPLATES[cond]:
                all_prompts.append(tmpl.format(sp=sp_txt))

    # Encode in one batched pass (~0.8s)
    chunk_embs = []
    for i in range(0, len(all_prompts), 64):
        chunk_embs.append(encode_texts(all_prompts[i:i + 64], txt_sess, tok))
    flat_embs = np.concatenate(chunk_embs, axis=0)  # [S * C * 2, 512]
    reshaped = flat_embs.reshape(len(species_list), len(CONDITIONS), 2, -1)
    cond_bank = np.mean(reshaped, axis=2)  # [S, C, 512]
    cond_bank = cond_bank / np.clip(np.linalg.norm(cond_bank, axis=-1, keepdims=True), 1e-8, None)

    os.makedirs(os.path.dirname(out_npz_path), exist_ok=True)
    np.savez_compressed(
        out_npz_path,
        species_names=np.array(species_list),
        cond_names=np.array(CONDITIONS),
        species_cond_embs=cond_bank.astype(np.float32),
    )
    print(
        f"[BuildDefectBank] Saved {len(species_list)}x{len(CONDITIONS)} symmetric condition embeddings "
        f"to {out_npz_path} ({os.path.getsize(out_npz_path)/1024:.1f} KB)",
        flush=True,
    )


if __name__ == "__main__":
    scratch_txt = r"C:\Users\Asus\.gemini\antigravity\brain\d96848c6-12e1-41f1-846e-b0a3cf30d62b\scratch\mc2_txt"
    out_npz = os.path.join(PROJECT_ROOT, "backend", "app", "models", "saved_models", "semantic", "produce_defect_bank.npz")
    build_defect_bank(
        mc2_text_onnx=os.path.join(scratch_txt, "text_model.onnx"),
        mc2_tokenizer_json=os.path.join(scratch_txt, "tokenizer.json"),
        out_npz_path=out_npz,
    )
