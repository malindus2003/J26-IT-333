"""
Semantic Multi-Object & Fine-Grained Fruit/Vegetable Identifier (v3.0)
Project: J26-IT-333 (AI + IoT-Based Smart Restaurant Management System)
Component 3: AI-Based Multi-Modal Food Spoilage Prediction & Quality Assessment
Author: Maddumage M. S. (IT23348820)

Architecture:
1. YOLOv8s-Worldv2 ONNX (320x320) -> fast multi-object produce region localization
2. MobileCLIP2-S0 FP32 ONNX (256x256) -> fine-grained classification across all
   47 Sri Lankan & global Fruit/Vegetable classes + Out-of-Distribution (OOD) rejection
3. CPU-tuned ONNX Runtime (8 intra-op threads) -> ~85-115 ms total CPU latency
"""

import os
import time
import logging
from typing import Dict, Any, List, Optional, Tuple
import cv2
import numpy as np

from backend.app.data.produce_encyclopedia import get_produce_profile

logger = logging.getLogger("GreenPulseSemanticID")


class SemanticProduceIdentifier:
    """Identifies single or multiple fruits and vegetables with bounding boxes using ONNX vision models."""

    YOLO_INPUT_SIZE = 320
    MC2_INPUT_SIZE = 256
    YOLO_CONF_THRESH = 0.045
    YOLO_IOU_THRESH = 0.45
    MAX_CANDIDATE_CROPS = 4
    MIN_PRODUCE_COS = 0.195
    TEMP_SCALE = 85.0
    FALLBACK_SPECIES = "Unknown / Unsupported Produce"

    def __init__(self, semantic_dir: Optional[str] = None):
        if semantic_dir is None:
            semantic_dir = os.path.join(
                os.path.dirname(os.path.abspath(__file__)), "saved_models", "semantic"
            )
        self.semantic_dir = semantic_dir
        self.is_ready = False
        self.vis_sess = None
        self.yolo_sess = None
        self.vis_input_name = "pixel_values"
        self.yolo_img_input = "images"
        self.yolo_txt_input = "txt_feats"

        self.class_names: List[str] = []
        self.full_names: List[str] = []
        self.display_names: List[str] = []
        self.categories: List[str] = []
        self.icons: List[str] = []
        self.scientific_names: List[str] = []
        self.class_embs: Optional[np.ndarray] = None
        self.ood_embs: Optional[np.ndarray] = None
        self.yolo_txt_feats: Optional[np.ndarray] = None

        self.defect_cond_names: List[str] = []
        self.defect_species_idx: Dict[str, int] = {}
        self.defect_cond_embs: Optional[np.ndarray] = None

        self._load_assets()

    def _load_assets(self):
        vis_path = os.path.join(self.semantic_dir, "mobileclip2_s0_vision.onnx")
        yolo_path = os.path.join(self.semantic_dir, "yolov8s_worldv2.onnx")
        bank_path = os.path.join(self.semantic_dir, "produce_semantic_bank.npz")

        if not (os.path.exists(vis_path) and os.path.exists(bank_path)):
            logger.warning(f"Semantic assets not found in {self.semantic_dir}; using fallback heuristics.")
            return

        try:
            import onnxruntime as ort

            bank = np.load(bank_path, allow_pickle=False)
            self.class_names = [str(x) for x in bank["class_names"]]
            self.full_names = [str(x) for x in bank["full_names"]]
            self.display_names = [str(x) for x in bank["display_names"]]
            self.categories = [str(x) for x in bank["categories"]]
            self.icons = [str(x) for x in bank["icons"]]
            self.scientific_names = [str(x) for x in bank["scientific_names"]]
            self.class_embs = bank["class_embs"].astype(np.float32)
            self.ood_embs = bank["ood_embs"].astype(np.float32)
            self.yolo_txt_feats = bank["yolo_txt_feats"].astype(np.float32)

            # 8 intra-op threads avoids thread-pool contention across 20 logical CPUs
            so = ort.SessionOptions()
            so.intra_op_num_threads = min(8, os.cpu_count() or 4)
            so.inter_op_num_threads = 1
            so.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL

            self.vis_sess = ort.InferenceSession(vis_path, sess_options=so, providers=["CPUExecutionProvider"])
            self.vis_input_name = self.vis_sess.get_inputs()[0].name

            if os.path.exists(yolo_path):
                self.yolo_sess = ort.InferenceSession(yolo_path, sess_options=so, providers=["CPUExecutionProvider"])
                y_inputs = [i.name for i in self.yolo_sess.get_inputs()]
                self.yolo_img_input = y_inputs[0]
                if len(y_inputs) > 1:
                    self.yolo_txt_input = y_inputs[1]

            defect_bank_path = os.path.join(self.semantic_dir, "produce_defect_bank.npz")
            if os.path.exists(defect_bank_path):
                dbank = np.load(defect_bank_path, allow_pickle=False)
                self.defect_species_idx = {str(s): idx for idx, s in enumerate(dbank["species_names"])}
                self.defect_cond_names = [str(c) for c in dbank["cond_names"]]
                self.defect_cond_embs = dbank["species_cond_embs"].astype(np.float32)

            self.is_ready = True
            self.warm_up()
            logger.info(
                f"Loaded SemanticProduceIdentifier ({len(self.class_names)} produce classes, "
                f"YOLO-World={'ON' if self.yolo_sess else 'OFF'})"
            )
        except Exception as e:
            logger.error(f"Failed to load SemanticProduceIdentifier: {e}")
            self.is_ready = False

    def warm_up(self):
        """Runs one dummy pass to initialize ONNX Runtime CPU arenas and avoid first-call spike."""
        if not self.is_ready:
            return
        try:
            dummy_mc2 = np.zeros((1, 3, self.MC2_INPUT_SIZE, self.MC2_INPUT_SIZE), dtype=np.float32)
            self.vis_sess.run(None, {self.vis_input_name: dummy_mc2})
            if self.yolo_sess is not None and self.yolo_txt_feats is not None:
                dummy_yolo = np.zeros((1, 3, self.YOLO_INPUT_SIZE, self.YOLO_INPUT_SIZE), dtype=np.float32)
                self.yolo_sess.run(None, {self.yolo_img_input: dummy_yolo, self.yolo_txt_input: self.yolo_txt_feats})
        except Exception as e:
            logger.debug(f"Semantic warmup skipped: {e}")

    def _preprocess_mc2_letterbox(
        self, img_rgb: np.ndarray, box_px: Optional[Tuple[int, int, int, int]] = None
    ) -> np.ndarray:
        """Letterbox-pads an image or crop to 256x256 [0, 1] CHW float32 without chopping aspect ratio edges."""
        h, w = img_rgb.shape[:2]
        if box_px is not None:
            x1, y1, x2, y2 = box_px
            pad_x = int((x2 - x1) * 0.06)
            pad_y = int((y2 - y1) * 0.06)
            x1 = max(0, x1 - pad_x)
            y1 = max(0, y1 - pad_y)
            x2 = min(w, x2 + pad_x)
            y2 = min(h, y2 + pad_y)
            if (x2 - x1) >= 16 and (y2 - y1) >= 16:
                crop = img_rgb[y1:y2, x1:x2]
            else:
                crop = img_rgb
        else:
            crop = img_rgb

        ch, cw = crop.shape[:2]
        target = self.MC2_INPUT_SIZE
        scale = min(target / max(cw, 1), target / max(ch, 1))
        nw = max(1, min(target, int(round(cw * scale))))
        nh = max(1, min(target, int(round(ch * scale))))
        resized = cv2.resize(crop, (nw, nh), interpolation=cv2.INTER_LINEAR)

        top = (target - nh) // 2
        bottom = target - nh - top
        left = (target - nw) // 2
        right = target - nw - left
        padded = cv2.copyMakeBorder(
            resized, top, bottom, left, right, cv2.BORDER_CONSTANT, value=(128, 128, 128)
        )
        return (padded.astype(np.float32) / 255.0).transpose(2, 0, 1)

    def _detect_candidate_boxes(self, img_rgb: np.ndarray) -> List[Tuple[int, int, int, int, float]]:
        """Runs YOLOv8s-Worldv2 at 320x320 to propose tight bounding boxes around distinct fruits/vegetables."""
        if self.yolo_sess is None or self.yolo_txt_feats is None:
            return []

        h0, w0 = img_rgb.shape[:2]
        sz = self.YOLO_INPUT_SIZE
        scale = min(sz / max(w0, 1), sz / max(h0, 1))
        nw = max(1, int(round(w0 * scale)))
        nh = max(1, int(round(h0 * scale)))
        resized = cv2.resize(img_rgb, (nw, nh), interpolation=cv2.INTER_LINEAR)

        dw = (sz - nw) // 2
        dh = (sz - nh) // 2
        canvas = np.full((sz, sz, 3), 114, dtype=np.uint8)
        canvas[dh:dh + nh, dw:dw + nw] = resized
        inp = (canvas.astype(np.float32) / 255.0).transpose(2, 0, 1)[np.newaxis, ...]

        out = self.yolo_sess.run(
            None, {self.yolo_img_input: inp, self.yolo_txt_input: self.yolo_txt_feats}
        )[0]
        preds = out[0].T  # [anchors, 4 + C]
        class_scores = preds[:, 4:]
        max_scores = class_scores.max(axis=1)
        keep = max_scores >= self.YOLO_CONF_THRESH
        if not np.any(keep):
            return []

        boxes = preds[keep, :4]
        confs = max_scores[keep]
        xywh = [
            [float(cx - bw / 2.0), float(cy - bh / 2.0), float(bw), float(bh)]
            for cx, cy, bw, bh in boxes
        ]
        indices = cv2.dnn.NMSBoxes(xywh, confs.tolist(), self.YOLO_CONF_THRESH, self.YOLO_IOU_THRESH)
        if len(indices) == 0:
            return []

        candidates: List[Tuple[int, int, int, int, float]] = []
        for idx in indices.flatten():
            x, y, bw, bh = xywh[int(idx)]
            x1 = max(0, int(round((x - dw) / scale)))
            y1 = max(0, int(round((y - dh) / scale)))
            x2 = min(w0, int(round((x + bw - dw) / scale)))
            y2 = min(h0, int(round((y + bh - dh) / scale)))
            box_w, box_h = x2 - x1, y2 - y1
            if box_w < max(20, int(0.05 * w0)) or box_h < max(20, int(0.05 * h0)):
                continue
            candidates.append((x1, y1, x2, y2, float(confs[int(idx)])))

        candidates.sort(key=lambda b: b[4], reverse=True)
        return candidates[: self.MAX_CANDIDATE_CROPS]

    def _score_embedding(self, emb: np.ndarray) -> Dict[str, Any]:
        """Matches a single L2-normalized embedding against 47 produce prototypes and OOD negatives."""
        sims = emb @ self.class_embs.T
        ood_sims = emb @ self.ood_embs.T
        max_ood_cos = float(np.max(ood_sims))
        best_idx = int(np.argmax(sims))
        best_cos = float(sims[best_idx])

        # Softmax calibration over top produce candidates
        scaled = (sims - np.max(sims)) * self.TEMP_SCALE
        exp_s = np.exp(scaled)
        probs = exp_s / np.sum(exp_s)

        is_valid = (best_cos >= self.MIN_PRODUCE_COS) and (max_ood_cos <= best_cos + 0.002)
        sorted_idx = np.argsort(sims)[::-1]

        top_probs = {self.class_names[int(i)]: float(probs[int(i)]) for i in sorted_idx[:5]}
        # Scale displayed confidence to reflect semantic cosine clarity + top-k separation
        raw_prob_pct = float(probs[best_idx]) * 100.0
        second_cos = float(sims[int(sorted_idx[1])]) if len(sorted_idx) > 1 else 0.0
        margin = max(0.0, best_cos - second_cos)
        calibrated_conf = min(99.2, max(raw_prob_pct, 68.0 + min(30.0, (best_cos - 0.19) * 140.0 + margin * 320.0)))

        return {
            "best_idx": best_idx,
            "species": self.class_names[best_idx],
            "full_name": self.full_names[best_idx],
            "display_name": self.display_names[best_idx],
            "category": self.categories[best_idx],
            "icon": self.icons[best_idx],
            "scientific_name": self.scientific_names[best_idx],
            "best_cos": best_cos,
            "max_ood_cos": max_ood_cos,
            "confidence": round(calibrated_conf if is_valid else 0.0, 1),
            "is_valid": is_valid,
            "sims": sims,
            "top_probs": top_probs,
            "sorted_idx": sorted_idx,
        }

    def _score_condition(self, emb: np.ndarray, species: str) -> Dict[str, float]:
        """Computes species-matched defect vs. fresh cosine deltas (`defect_sim - fresh_sim`)."""
        if self.defect_cond_embs is None or species not in self.defect_species_idx:
            return {}
        row_embs = self.defect_cond_embs[self.defect_species_idx[species]]  # [5, 512]
        sims = emb @ row_embs.T
        fresh_sim = float(sims[0])
        return {
            self.defect_cond_names[j]: round(float(sims[j]) - fresh_sim, 4)
            for j in range(1, len(self.defect_cond_names))
        }

    @staticmethod
    def _box_iou_px(a: Tuple[int, int, int, int], b: Tuple[int, int, int, int]) -> float:
        ix1, iy1 = max(a[0], b[0]), max(a[1], b[1])
        ix2, iy2 = min(a[2], b[2]), min(a[3], b[3])
        inter = max(0, ix2 - ix1) * max(0, iy2 - iy1)
        if inter <= 0:
            return 0.0
        ua = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter
        return inter / max(ua, 1)

    @staticmethod
    def _containment_ratio(inner: Tuple[int, int, int, int], outer: Tuple[int, int, int, int]) -> float:
        ix1, iy1 = max(inner[0], outer[0]), max(inner[1], outer[1])
        ix2, iy2 = min(inner[2], outer[2]), min(inner[3], outer[3])
        inter = max(0, ix2 - ix1) * max(0, iy2 - iy1)
        inner_area = max(1, (inner[2] - inner[0]) * (inner[3] - inner[1]))
        return inter / inner_area

    def identify(
        self,
        img_bgr: np.ndarray,
        fg_box_px: Optional[Tuple[int, int, int, int]] = None,
        expected_produce: Optional[str] = None
    ) -> Optional[Dict[str, Any]]:
        """
        Identifies produce item(s) in BGR image with names, confidence scores, and bounding boxes.
        Returns None if semantic ONNX models are not loaded.
        """
        if not self.is_ready or self.vis_sess is None:
            return None

        t0 = time.perf_counter()
        h0, w0 = img_bgr.shape[:2]
        frame_area = max(float(w0 * h0), 1.0)
        img_rgb = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2RGB)

        # 1. Localize candidate produce bounding boxes with YOLOv8s-Worldv2
        t_y0 = time.perf_counter()
        yolo_boxes = self._detect_candidate_boxes(img_rgb)
        yolo_ms = round((time.perf_counter() - t_y0) * 1000.0, 1)

        # 2. Build single batched input: [full_image] + candidate crops (or foreground crop if 0 YOLO hits)
        batch_imgs = [self._preprocess_mc2_letterbox(img_rgb, None)]
        crop_boxes: List[Tuple[int, int, int, int]] = []

        if yolo_boxes:
            for x1, y1, x2, y2, _ in yolo_boxes:
                crop_boxes.append((x1, y1, x2, y2))
                batch_imgs.append(self._preprocess_mc2_letterbox(img_rgb, (x1, y1, x2, y2)))
        elif fg_box_px is not None:
            fx1, fy1, fx2, fy2 = fg_box_px
            area_frac = ((fx2 - fx1) * (fy2 - fy1)) / frame_area
            if 0.04 <= area_frac <= 0.85:
                crop_boxes.append((fx1, fy1, fx2, fy2))
                batch_imgs.append(self._preprocess_mc2_letterbox(img_rgb, (fx1, fy1, fx2, fy2)))

        # 3. Single batched MobileCLIP2-S0 vision forward pass
        t_v0 = time.perf_counter()
        batch_arr = np.stack(batch_imgs, axis=0).astype(np.float32)
        embs = self.vis_sess.run(None, {self.vis_input_name: batch_arr})[0]
        embs = embs / np.clip(np.linalg.norm(embs, axis=-1, keepdims=True), 1e-8, None)
        mc2_ms = round((time.perf_counter() - t_v0) * 1000.0, 1)

        full_res = self._score_embedding(embs[0])
        full_res["emb"] = embs[0]
        crop_results = []
        for i in range(len(crop_boxes)):
            cr = self._score_embedding(embs[1 + i])
            cr["emb"] = embs[1 + i]
            crop_results.append(cr)

        # Reject non-produce images (meat, fish, dairy, electronics, empty tables)
        # when full frame prefers OOD and no clear multi-object produce platter exists.
        strong_ood_full = (full_res["max_ood_cos"] > full_res["best_cos"] + 0.002) or (
            full_res["best_cos"] < 0.176 and full_res["max_ood_cos"] >= 0.125
        )
        max_crop_cos = max((cr["best_cos"] for cr in crop_results), default=0.0)
        if strong_ood_full and max_crop_cos < 0.275 and not (expected_produce and expected_produce != "auto"):
            return {
                "species": self.FALLBACK_SPECIES,
                "full_name": self.FALLBACK_SPECIES,
                "display_name": self.FALLBACK_SPECIES,
                "confidence": 0.0,
                "is_supported": False,
                "species_probabilities": {},
                "alternative_predictions": [],
                "detected_objects": [],
                "condition_signals": {},
                "latency_ms": {"yolo_ms": yolo_ms, "mc2_ms": mc2_ms, "total_ms": round((time.perf_counter() - t0) * 1000.0, 1)},
            }

        # 4. Collect confirmed produce objects & suppress nested leaf/spot fragments inside larger produce
        valid_crop_pairs: List[Tuple[Tuple[int, int, int, int], Dict[str, Any], float]] = []
        for box, cres in zip(crop_boxes, crop_results):
            if not cres["is_valid"]:
                continue
            area_frac = ((box[2] - box[0]) * (box[3] - box[1])) / frame_area
            rank_score = cres["best_cos"] + 0.035 * float(np.sqrt(max(area_frac, 0.0)))
            valid_crop_pairs.append((box, cres, area_frac, rank_score))

        # Prune nested fragments first by sorting largest valid objects before small sub-patches,
        # then re-sort kept distinct objects by confidence rank_score for primary display.
        valid_crop_pairs.sort(key=lambda item: item[2], reverse=True)
        pruned_pairs: List[Tuple[Tuple[int, int, int, int], Dict[str, Any], float]] = []
        for box, cres, area_frac, r_score in valid_crop_pairs:
            box_area = (box[2] - box[0]) * (box[3] - box[1])
            is_dup_or_fragment = False
            for kept_box, _, _ in pruned_pairs:
                kept_area = (kept_box[2] - kept_box[0]) * (kept_box[3] - kept_box[1])
                if self._box_iou_px(box, kept_box) > 0.55:
                    is_dup_or_fragment = True
                    break
                if box_area < kept_area * 0.45 and self._containment_ratio(box, kept_box) > 0.72:
                    is_dup_or_fragment = True
                    break
            if not is_dup_or_fragment:
                pruned_pairs.append((box, cres, r_score))

        pruned_pairs.sort(key=lambda item: item[2], reverse=True)
        dedup_pairs: List[Tuple[Tuple[int, int, int, int], Dict[str, Any]]] = [
            (box, cres) for box, cres, _ in pruned_pairs
        ]

        detected_objects: List[Dict[str, Any]] = []
        for box, cres in dedup_pairs:
            x1, y1, x2, y2 = box
            detected_objects.append({
                "species": cres["species"],
                "full_name": cres["full_name"],
                "display_name": cres["display_name"],
                "category": cres["category"],
                "icon": cres["icon"],
                "scientific_name": cres["scientific_name"],
                "confidence": cres["confidence"],
                "cosine_score": round(cres["best_cos"], 3),
                "condition_signals": self._score_condition(cres["emb"], cres["species"]),
                "bbox": {
                    "x": max(0, min(98, int(round(x1 * 100.0 / max(w0, 1))))),
                    "y": max(0, min(98, int(round(y1 * 100.0 / max(h0, 1))))),
                    "width": max(2, min(100, int(round((x2 - x1) * 100.0 / max(w0, 1))))),
                    "height": max(2, min(100, int(round((y2 - y1) * 100.0 / max(h0, 1))))),
                },
            })

        # 5. Determine primary species verdict
        best_verdict = full_res
        if dedup_pairs:
            top_box, top_crop_res = dedup_pairs[0]
            top_area_frac = ((top_box[2] - top_box[0]) * (top_box[3] - top_box[1])) / frame_area
            # Use tight crop when full frame failed OOD or crop provides a cleaner zoomed view
            if (not full_res["is_valid"]) or (top_crop_res["best_cos"] >= full_res["best_cos"] + 0.008) or (len(dedup_pairs) >= 2 and top_area_frac >= 0.08):
                best_verdict = top_crop_res

        def _aggregate_condition_signals(primary_sp: str) -> Dict[str, float]:
            agg = self._score_condition(full_res["emb"], primary_sp)
            for (bx1, by1, bx2, by2), cres in dedup_pairs:
                if ((bx2 - bx1) * (by2 - by1)) / frame_area < 0.04:
                    continue
                cs = self._score_condition(cres["emb"], cres["species"])
                for k, v in cs.items():
                    if k not in agg or v > agg[k]:
                        agg[k] = v
            return agg

        # If manual target commodity override was selected, honor it while keeping non-produce guard
        has_manual_override = bool(expected_produce and expected_produce != "auto")
        if has_manual_override:
            ep_profile = get_produce_profile(expected_produce)
            if ep_profile:
                short = ep_profile.get("short_name", expected_produce)
                full_n = ep_profile.get("produce_name", short)
                disp = full_n if short.lower() in full_n.lower() else f"{short} ({full_n})"
                if best_verdict["is_valid"] or full_res["best_cos"] >= 0.14:
                    species = short
                    is_supported = True
                    conf_pct = max(best_verdict["confidence"], 92.0)
                    top_dict = {short: round(conf_pct, 1)}
                    for i in full_res["sorted_idx"][:4]:
                        cn = self.class_names[int(i)]
                        if cn != short:
                            top_dict[cn] = round(full_res["top_probs"].get(cn, 0.01) * 100.0, 1)
                    alts = [{"produce": k, "confidence": v} for k, v in top_dict.items()][:5]
                    if not detected_objects and fg_box_px is not None:
                        fx1, fy1, fx2, fy2 = fg_box_px
                        detected_objects.append({
                            "species": short,
                            "full_name": full_n,
                            "display_name": disp,
                            "category": ep_profile.get("category", "Fruits"),
                            "icon": ep_profile.get("icon", "🍎"),
                            "scientific_name": ep_profile.get("scientific_name", ""),
                            "confidence": conf_pct,
                            "condition_signals": self._score_condition(full_res["emb"], short),
                            "bbox": {
                                "x": max(0, int(round(fx1 * 100.0 / max(w0, 1)))),
                                "y": max(0, int(round(fy1 * 100.0 / max(h0, 1)))),
                                "width": max(2, int(round((fx2 - fx1) * 100.0 / max(w0, 1)))),
                                "height": max(2, int(round((fy2 - fy1) * 100.0 / max(h0, 1)))),
                            },
                        })
                    return {
                        "species": species,
                        "full_name": full_n,
                        "display_name": disp,
                        "confidence": round(conf_pct, 1),
                        "is_supported": is_supported,
                        "species_probabilities": top_dict,
                        "alternative_predictions": alts,
                        "detected_objects": detected_objects,
                        "condition_signals": _aggregate_condition_signals(short),
                        "latency_ms": {"yolo_ms": yolo_ms, "mc2_ms": mc2_ms, "total_ms": round((time.perf_counter() - t0) * 1000.0, 1)},
                    }

        if not best_verdict["is_valid"]:
            return {
                "species": self.FALLBACK_SPECIES,
                "full_name": self.FALLBACK_SPECIES,
                "display_name": self.FALLBACK_SPECIES,
                "confidence": 0.0,
                "is_supported": False,
                "species_probabilities": {},
                "alternative_predictions": [],
                "detected_objects": [],
                "condition_signals": {},
                "latency_ms": {"yolo_ms": yolo_ms, "mc2_ms": mc2_ms, "total_ms": round((time.perf_counter() - t0) * 1000.0, 1)},
            }

        # Sync single bounding box label with full-frame verdict when full frame wins
        if len(detected_objects) == 1 and best_verdict is full_res:
            detected_objects[0].update({
                "species": full_res["species"],
                "full_name": full_res["full_name"],
                "display_name": full_res["display_name"],
                "category": full_res["category"],
                "icon": full_res["icon"],
                "scientific_name": full_res["scientific_name"],
                "confidence": full_res["confidence"],
                "cosine_score": round(full_res["best_cos"], 3),
                "condition_signals": self._score_condition(full_res["emb"], full_res["species"]),
            })

        # Fallback bounding box from foreground segmentation if YOLO-World missed a macro close-up
        if not detected_objects and fg_box_px is not None:
            fx1, fy1, fx2, fy2 = fg_box_px
            detected_objects.append({
                "species": best_verdict["species"],
                "full_name": best_verdict["full_name"],
                "display_name": best_verdict["display_name"],
                "category": best_verdict["category"],
                "icon": best_verdict["icon"],
                "scientific_name": best_verdict["scientific_name"],
                "confidence": best_verdict["confidence"],
                "cosine_score": round(best_verdict["best_cos"], 3),
                "condition_signals": self._score_condition(best_verdict["emb"], best_verdict["species"]),
                "bbox": {
                    "x": max(0, int(round(fx1 * 100.0 / max(w0, 1)))),
                    "y": max(0, int(round(fy1 * 100.0 / max(h0, 1)))),
                    "width": max(2, int(round((fx2 - fx1) * 100.0 / max(w0, 1)))),
                    "height": max(2, int(round((fy2 - fy1) * 100.0 / max(h0, 1)))),
                },
            })

        # Normalize top-5 probabilities cleanly to sum to 100% across displayed alternatives
        top_5_items = [
            (self.class_names[int(i)], float(best_verdict["sims"][int(i)]))
            for i in best_verdict["sorted_idx"][:5]
        ]
        top_scores = np.array([s for _, s in top_5_items], dtype=np.float32)
        exp_t = np.exp((top_scores - np.max(top_scores)) * self.TEMP_SCALE)
        norm_t = exp_t / np.sum(exp_t)
        species_probs_dict = {
            name: round(float(p) * 100.0, 1)
            for (name, _), p in zip(top_5_items, norm_t)
        }
        alts = []
        for (name, _), p in zip(top_5_items, norm_t):
            prof = get_produce_profile(name)
            alts.append({
                "produce": name,
                "full_name": prof["produce_name"] if prof else name,
                "category": prof["category"] if prof else "Fruits",
                "icon": prof["icon"] if prof else "🍎",
                "confidence": round(float(p) * 100.0, 1),
            })

        return {
            "species": best_verdict["species"],
            "full_name": best_verdict["full_name"],
            "display_name": best_verdict["display_name"],
            "confidence": best_verdict["confidence"],
            "is_supported": True,
            "species_probabilities": species_probs_dict,
            "alternative_predictions": alts,
            "detected_objects": detected_objects,
            "condition_signals": _aggregate_condition_signals(best_verdict["species"]),
            "latency_ms": {
                "yolo_ms": yolo_ms,
                "mc2_ms": mc2_ms,
                "total_ms": round((time.perf_counter() - t0) * 1000.0, 1),
            },
        }
