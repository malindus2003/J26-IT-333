"""
Build Offline Semantic Embedding Bank for 47 Fruits & Vegetables + OOD Rejection.
Pre-computes L2-normalized FP32 text embeddings for:
1. MobileCLIP2-S0 (fine-grained fruit/vegetable classification across 47 classes + OOD negatives)
2. YOLOv8s-Worldv2 (multi-object produce localization text anchors)

Saves a compact <500 KB `.npz` bank into backend/app/models/saved_models/semantic/
so runtime inference requires only lightweight vision ONNX models with zero PyTorch.
"""

import os
import sys
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
if PROJECT_ROOT not in sys.path:
    sys.path.insert(0, PROJECT_ROOT)

from backend.app.data.produce_encyclopedia import PRODUCE_ENCYCLOPEDIA, get_produce_profile

# Visual descriptors optimized for single, sliced, ripe, overripe, and spoiled states
SPECIES_VISUAL_PROMPTS = {
    "Banana": [
        "curved yellow banana", "bunch of yellow bananas",
        "green unripe banana", "overripe brown spotted banana", "blackened rotten banana"
    ],
    "Mango": [
        "whole mango fruit with smooth red-yellow-green skin", "ripe golden yellow mango fruit",
        "green raw mango fruit", "rotting mango with dark black anthracnose spots"
    ],
    "Papaya": [
        "whole elongated yellow-orange papaya fruit",
        "halved papaya fruit with bright orange flesh and black round seeds", "green raw papaya fruit"
    ],
    "Pineapple": [
        "whole pineapple with spiky green leaf crown and diamond scaly skin",
        "sliced yellow pineapple rings or chunks"
    ],
    "Avocado": [
        "whole avocado with dark green or blackish bumpy pebbly skin",
        "cut avocado half showing creamy green flesh and large round brown pit",
        "overripe bruised spotted dark green avocado"
    ],
    "Peach": [
        "velvety fuzzy peach stone fruit with orange-crimson blush and vertical crease",
        "fresh fuzzy ripe peach fruit"
    ],
    "Apple": [
        "shiny red apple with smooth skin and thin stem",
        "green granny smith apple", "red-yellow Fuji or Gala apple",
        "rotten bruised apple with sunken brown rot spot"
    ],
    "Strawberry": [
        "bright red strawberry covered with tiny yellow seeds and green leafy cap",
        "fresh red strawberries", "moldy rotting strawberry with white or grey fungal fuzz"
    ],
    "Orange": [
        "round bright orange citrus fruit with dimpled pebbled peel", "navel orange fruit",
        "sliced orange citrus segments", "moldy rotten orange covered with green white fungal mold"
    ],
    "Lime": [
        "small round green lime citrus fruit", "bright yellow oval lemon citrus fruit",
        "halved green lime or yellow lemon wedge"
    ],
    "Grapes": [
        "cluster bunch of round green grapes on stems", "bunch of purple or red table grapes"
    ],
    "Watermelon": [
        "large round striped dark green watermelon melon",
        "sliced red watermelon wedge with black seeds and green rind"
    ],
    "Guava": [
        "round pale green guava fruit", "halved white or pink guava fruit packed with small seeds"
    ],
    "Pomegranate": [
        "round red leathery pomegranate fruit with crown calyx",
        "opened pomegranate showing shiny ruby red translucent aril seeds"
    ],
    "Passion Fruit": [
        "smooth or wrinkled round dark purple passion fruit", "smooth yellow passion fruit",
        "halved passion fruit shell filled with orange jelly pulp and black seeds"
    ],
    "Dragon Fruit": [
        "bright magenta pink dragon fruit pitaya with green leaf-like scales",
        "halved dragon fruit showing white or red flesh speckled with black seeds"
    ],
    "Jackfruit": [
        "large bumpy green spiky jackfruit", "golden yellow fleshy jackfruit bulbs arils"
    ],
    "Pear": [
        "bell or teardrop shaped green pear fruit", "ripe yellow Bosc or Bartlett pear"
    ],
    "Plum": [
        "smooth oval dark purple or red plum fruit with dusty bloom"
    ],
    "Kiwi": [
        "fuzzy brown oval kiwifruit",
        "sliced kiwi showing bright green flesh, white core, and ring of black seeds"
    ],
    "Tomato": [
        "glossy red round tomato with green star-shaped stem calyx",
        "soft overripe wrinkled red tomato", "cluster of red cherry tomatoes"
    ],
    "Carrot": [
        "long tapered bright orange carrot roots", "bunch of fresh orange carrots"
    ],
    "Spinach": [
        "bunch of flat dark green spinach leaves", "wilted yellowing green spinach leaves"
    ],
    "Gotukola": [
        "gotukola centella asiatica bunch of small round kidney-shaped green leaves on thin stems"
    ],
    "Kankun": [
        "water spinach kankun bunch of hollow green stems and long arrow-shaped leaves"
    ],
    "Mukunuwenna": [
        "bunch of small narrow lance-shaped dark green leafy stems mukunuwenna"
    ],
    "Lettuce": [
        "crisp upright green romaine lettuce head", "round leafy green iceberg lettuce head"
    ],
    "Green Chillies": [
        "long slender shiny green hot chili pepper pods", "pile of fresh green chili peppers"
    ],
    "Capsicum": [
        "blocky hollow four-lobed green sweet bell pepper capsicum",
        "red or yellow sweet bell pepper capsicum"
    ],
    "Cucumber": [
        "long cylindrical green cucumber vegetable", "sliced round green cucumber"
    ],
    "Green Beans": [
        "bundle of long slender snap green bean pods"
    ],
    "Potato": [
        "raw brown tan oval potato tubers with matte earthy skin", "pile of raw unpeeled potatoes"
    ],
    "Eggplant": [
        "glossy deep purple aubergine eggplant brinjal with green cap",
        "long slender purple Asian eggplant brinjal"
    ],
    "Red Onion": [
        "whole red purple papery skinned onion bulbs shallots", "pile of raw red onions"
    ],
    "Garlic": [
        "white papery segmented garlic bulb and loose cloves"
    ],
    "Cabbage": [
        "tightly packed round layered green cabbage head", "red purple cabbage head"
    ],
    "Cauliflower": [
        "white curd head of cauliflower surrounded by green outer leaves"
    ],
    "Broccoli": [
        "dense dark green broccoli floret crown on thick green stem"
    ],
    "Beetroot": [
        "round dark reddish purple beetroot bulb with earthy skin and red stems",
        "sliced deep crimson or concentric striped beetroot root"
    ],
    "Pumpkin": [
        "whole round ribbed orange pumpkin squash",
        "hard green-brown kabocha or orange pumpkin wedge with seeds"
    ],
    "Bitter Gourd": [
        "warty bumpy green bitter gourd karawila bitter melon covered in ridges"
    ],
    "Snake Gourd": [
        "very long slender pale striped snake gourd vegetable"
    ],
    "Ridge Gourd": [
        "long dark green sharply ribbed ridged luffa gourd"
    ],
    "Radish": [
        "long white tapered daikon radish root", "red globe radishes"
    ],
    "Okra": [
        "pointed five-sided fuzzy green okra ladies finger pods"
    ],
    "Mushroom": [
        "fresh white button mushrooms", "clusters of pale grey edible oyster mushrooms"
    ],
    "Ginger": [
        "knobby branching light-tan raw ginger rhizome root"
    ],
}

OOD_PROMPTS = [
    "raw red beef steak or pork meat",
    "raw pink chicken meat poultry breast",
    "raw salmon fillet or fish or raw shrimp prawns",
    "block of yellow cheese, yogurt cup, or glass bottle of milk",
    "cooked rice, noodles, pizza, burger, or plated restaurant meal",
    "electronic circuit board microcontroller wires sensors",
    "empty flat gray or white wall texture or empty wooden table",
    "plastic bottle metal tool stone cardboard box human face or hand"
]

# Prompts for YOLOv8s-Worldv2 (CLIP ViT-B/32 aligned multi-object localization)
YOLO_ANCHOR_PROMPTS = [
    "apple", "banana", "orange", "strawberry", "mango", "papaya", "pineapple",
    "avocado", "peach", "lime", "lemon", "grapes", "watermelon", "guava",
    "pomegranate", "passion fruit", "dragon fruit", "jackfruit", "pear", "plum", "kiwi",
    "tomato", "carrot", "spinach", "lettuce", "chili pepper", "bell pepper",
    "cucumber", "green beans", "potato", "eggplant", "onion", "garlic",
    "cabbage", "cauliflower", "broccoli", "beetroot", "pumpkin", "bitter gourd",
    "radish", "okra", "mushroom", "ginger", "fruit", "vegetable"
]


def _encode_mc2_texts(texts, txt_sess, tok):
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


def _encode_clip_texts(texts, clip_txt_sess, clip_tok):
    all_ids = []
    for t in texts:
        enc = clip_tok.encode(t)
        ids = enc.ids[:77]
        if len(ids) < 77:
            ids = ids + [0] * (77 - len(ids))
        all_ids.append(ids)
    arr = np.array(all_ids, dtype=np.int64)
    in_name = clip_txt_sess.get_inputs()[0].name
    emb = clip_txt_sess.run(None, {in_name: arr})[0]
    emb = emb / np.clip(np.linalg.norm(emb, axis=-1, keepdims=True), 1e-8, None)
    return emb.astype(np.float32)


def build_bank(
    mc2_text_onnx: str,
    mc2_tokenizer_json: str,
    clip_text_onnx: str,
    clip_tokenizer_json: str,
    out_npz_path: str
):
    so = ort.SessionOptions()
    so.intra_op_num_threads = 8
    so.inter_op_num_threads = 1

    print("[BuildBank] Loading MobileCLIP2-S0 text encoder...", flush=True)
    mc2_txt_sess = ort.InferenceSession(mc2_text_onnx, sess_options=so, providers=["CPUExecutionProvider"])
    mc2_tok = Tokenizer.from_file(mc2_tokenizer_json)

    class_names = []
    full_names = []
    display_names = []
    categories = []
    icons = []
    scientific_names = []
    class_embs = []

    for species, descs in SPECIES_VISUAL_PROMPTS.items():
        prompts = [f"a photo of {d}" for d in descs] + [f"a close-up photo of {d}" for d in descs]
        embs = _encode_mc2_texts(prompts, mc2_txt_sess, mc2_tok)
        mean_emb = np.mean(embs, axis=0)
        mean_emb = mean_emb / np.clip(np.linalg.norm(mean_emb), 1e-8, None)

        prof = get_produce_profile(species)
        full_name = prof["produce_name"] if prof else species
        cat = prof["category"] if prof else "Fruits"
        icon = prof["icon"] if prof else "🍎"
        sci = prof["scientific_name"] if prof else ""
        disp = full_name if species.lower() in full_name.lower() else f"{species} ({full_name})"

        class_names.append(species)
        full_names.append(full_name)
        display_names.append(disp)
        categories.append(cat)
        icons.append(icon)
        scientific_names.append(sci)
        class_embs.append(mean_emb)

    class_embs = np.stack(class_embs, axis=0).astype(np.float32)
    ood_embs = _encode_mc2_texts([f"a photo of {p}" for p in OOD_PROMPTS], mc2_txt_sess, mc2_tok)

    print("[BuildBank] Loading CLIP ViT-B/32 text encoder for YOLO-World anchors...", flush=True)
    clip_txt_sess = ort.InferenceSession(clip_text_onnx, sess_options=so, providers=["CPUExecutionProvider"])
    clip_tok = Tokenizer.from_file(clip_tokenizer_json)
    yolo_txt_feats = _encode_clip_texts(YOLO_ANCHOR_PROMPTS, clip_txt_sess, clip_tok)
    yolo_txt_feats = yolo_txt_feats[np.newaxis, ...].astype(np.float32)  # [1, M, 512]

    os.makedirs(os.path.dirname(out_npz_path), exist_ok=True)
    np.savez_compressed(
        out_npz_path,
        class_names=np.array(class_names),
        full_names=np.array(full_names),
        display_names=np.array(display_names),
        categories=np.array(categories),
        icons=np.array(icons),
        scientific_names=np.array(scientific_names),
        class_embs=class_embs,
        ood_embs=ood_embs,
        yolo_anchors=np.array(YOLO_ANCHOR_PROMPTS),
        yolo_txt_feats=yolo_txt_feats
    )
    print(
        f"[BuildBank] Saved {len(class_names)} produce classes + {len(OOD_PROMPTS)} OOD classes + "
        f"{len(YOLO_ANCHOR_PROMPTS)} YOLO anchors to {out_npz_path} ({os.path.getsize(out_npz_path)/1024:.1f} KB)",
        flush=True
    )


if __name__ == "__main__":
    scratch = r"C:\Users\Asus\.gemini\antigravity\brain\d96848c6-12e1-41f1-846e-b0a3cf30d62b\scratch"
    out_dir = os.path.join(PROJECT_ROOT, "backend", "app", "models", "saved_models", "semantic")
    build_bank(
        mc2_text_onnx=os.path.join(scratch, "mc2", "text_model.onnx"),
        mc2_tokenizer_json=os.path.join(scratch, "mc2", "tokenizer.json"),
        clip_text_onnx=os.path.join(scratch, "yoloworld", "onnx", "text_model_int8.onnx"),
        clip_tokenizer_json=os.path.join(scratch, "yoloworld", "tokenizer.json"),
        out_npz_path=os.path.join(out_dir, "produce_semantic_bank.npz")
    )
