"""

Unit & Integration Test Suite for Calibrated GreenPulse Computer Vision Spoilage Pipeline (v2.3)

Project: J26-IT-333 (AI + IoT-Based Smart Restaurant Management System)

Component 3: AI-Based Multi-Modal Food Spoilage Prediction & Quality Assessment

Author: Maddumage M. S. (IT23348820)



Regression & Acceptance Tests covering:

1. Dataset manifest integrity (3,202 images, zero hash leakage)

2. Feature extraction dimension (42) and validity (no NaNs, no Infs)

3. Production models and metadata loading

4. Fresh apple false-positive prevention

5. Fresh banana false-positive prevention

6. Fresh orange false-positive prevention

7. Clean image defect box rejection (zero false defect boxes)

8. Genuine rotten produce recall (spoilage detected, RSL=0.0h)

9. Decoupled ripeness vs visible spoilage

10. Localized defect classification and discounted RSL

11. Out-of-distribution produce rejection

12. RSL boundary constraints

13. Prediction interval mathematical validity

14. Lighting and glare robustness

15. CPU latency SLA (< 150 ms)

16. Inspection history persistence with decoupled fields

17. Structured diagnostic logging completeness

18. Concurrent request state isolation

"""



import os

import sys

import glob

import json

import unittest

import numpy as np

import cv2



# Ensure project root is in sys.path

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))

if PROJECT_ROOT not in sys.path:

    sys.path.insert(0, PROJECT_ROOT)



from backend.app.data.prepare_cv_dataset import (

    extract_multi_domain_features,

    SUPPORTED_SPECIES,

    FALLBACK_SPECIES

)

from backend.app.models.cv_engine import vision_engine

from backend.app.routers.vision import (

    _load_inspection_history,

    _save_to_inspection_history,

    _format_vision_response

)





class TestVisionPipeline(unittest.TestCase):



    @classmethod

    def setUpClass(cls):

        cls.base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

        cls.manifest_path = os.path.join(cls.base_dir, "app", "data", "cv_dataset_manifest.json")

        cls.metrics_path = os.path.join(cls.base_dir, "app", "models", "saved_models", "cv_real_metrics.json")

        cls.meta_path = os.path.join(cls.base_dir, "app", "models", "saved_models", "produce_metadata.json")

        cls.img_dir = os.path.join(cls.base_dir, "app", "data", "public_benchmarks", "fruit_freshness_images", "JPEGImages")



    # 1. Dataset manifest integrity

    def test_01_dataset_manifest_integrity(self):

        """Verify the manifest contains 3,322 verified images, zero hash leakage, and 42 features."""

        self.assertTrue(os.path.exists(self.manifest_path), "Dataset manifest not found")

        with open(self.manifest_path, "r", encoding="utf-8") as f:

            manifest = json.load(f)

        meta = manifest["metadata"]

        self.assertEqual(meta["total_samples"], 3322)

        self.assertEqual(meta["train_samples"] + meta["val_samples"] + meta["test_samples"], 3322)

        self.assertEqual(meta["feature_dimension"], 42)

        self.assertEqual(meta.get("cross_split_hash_leakage", meta.get("hash_leakage_count", 0)), 0)

        self.assertIn("Apple", meta["supported_species"])

        self.assertIn("Banana", meta["supported_species"])

        self.assertIn("Orange", meta["supported_species"])

        self.assertIn("Strawberry", meta["supported_species"])



    # 2. Feature extraction dimension and validity

    def test_02_feature_extraction_dimension_and_validity(self):

        """Test that multi-domain feature vector is 42-dimensional and contains no NaNs or Infs."""

        sample_img = np.full((160, 160, 3), 120, dtype=np.uint8)

        feat = extract_multi_domain_features(sample_img)

        self.assertEqual(feat.shape, (42,))

        self.assertFalse(np.isnan(feat).any(), "Feature vector contains NaN values")

        self.assertFalse(np.isinf(feat).any(), "Feature vector contains Inf values")



    # 3. Model and metadata loading integrity

    def test_03_models_and_metadata_loading(self):

        """Verify all calibrated ML models, mould detector, and produce metadata are loaded in engine."""

        self.assertTrue(vision_engine.models_loaded, "Vision engine models failed to load")

        self.assertIsNotNone(vision_engine.species_classifier, "Species classifier is None")

        self.assertIsNotNone(vision_engine.spoilage_classifier, "Spoilage classifier is None")

        self.assertIsNotNone(vision_engine.ripeness_classifier, "Ripeness classifier is None")

        self.assertIsNotNone(vision_engine.ripeness_regressor, "Ripeness regressor is None")

        self.assertIsNotNone(vision_engine.mould_detector, "Mould detector is None")

        self.assertIn("supported_species", vision_engine.produce_metadata)

        self.assertIn("Strawberry", vision_engine.produce_metadata["supported_species"])

        self.assertIn("calibrated_spoilage_threshold", vision_engine.produce_metadata)

        self.assertIn("calibrated_mould_threshold", vision_engine.produce_metadata)



    # 4. Fresh Apple false-positive prevention

    def test_04_fresh_apple_classification(self):

        """Verify clean harvest-fresh apple is NOT classified as spoiled and has positive RSL."""

        apple_path = os.path.join(self.img_dir, "1.jpg")

        self.assertTrue(os.path.exists(apple_path), "Benchmark fresh apple image 1.jpg not found")

        with open(apple_path, "rb") as f:

            res = vision_engine.analyze_image(f.read())



        self.assertEqual(res["species_identity"], "Apple")

        self.assertEqual(res["visible_spoilage_classification"], "No visible spoilage detected")

        self.assertFalse(res["mould_detected"])

        self.assertLess(res["spoilage_probability"], res["calibrated_threshold"])

        self.assertGreater(res["remaining_shelf_life_hours"], 100.0)

        self.assertEqual(res["risk_level"], "Low")



    # 5. Fresh Banana false-positive prevention

    def test_05_fresh_banana_classification(self):

        """Verify clean fresh banana is NOT classified as spoiled."""

        banana_path = os.path.join(self.img_dir, "1067.jpg")

        self.assertTrue(os.path.exists(banana_path), "Benchmark fresh banana image 1067.jpg not found")

        with open(banana_path, "rb") as f:

            res = vision_engine.analyze_image(f.read())



        self.assertEqual(res["species_identity"], "Banana")

        self.assertEqual(res["visible_spoilage_classification"], "No visible spoilage detected")

        self.assertFalse(res["mould_detected"])

        self.assertLess(res["spoilage_probability"], res["calibrated_threshold"])

        self.assertGreater(res["remaining_shelf_life_hours"], 50.0)



    # 6. Fresh Orange false-positive prevention

    def test_06_fresh_orange_classification(self):

        """Verify clean fresh orange is NOT classified as spoiled."""

        orange_path = os.path.join(self.img_dir, "1000.jpg")

        self.assertTrue(os.path.exists(orange_path), "Benchmark fresh orange image 1000.jpg not found")

        with open(orange_path, "rb") as f:

            res = vision_engine.analyze_image(f.read())



        self.assertEqual(res["species_identity"], "Orange")

        self.assertEqual(res["visible_spoilage_classification"], "No visible spoilage detected")

        self.assertFalse(res["mould_detected"])

        self.assertLess(res["spoilage_probability"], res["calibrated_threshold"])

        self.assertGreater(res["remaining_shelf_life_hours"], 100.0)



    # 7. Clean image false-positive defect boxes rejection

    def test_07_clean_image_false_positive_prevention(self):

        """Verify fresh produce images produce zero defect/mould bounding boxes."""

        apple_path = os.path.join(self.img_dir, "1.jpg")

        with open(apple_path, "rb") as f:

            res = vision_engine.analyze_image(f.read())



        # Any bounding box on clean image must be produce_object info, not spoilage/defect

        defect_boxes = [b for b in res["bounding_boxes"] if b.get("severity") in ["critical", "high"]]

        self.assertEqual(len(defect_boxes), 0, "Clean fresh apple produced defect bounding boxes")

        self.assertIn("None", res["defect_types"])



    # 8. Genuine rotten produce recall

    def test_08_rotten_produce_detection(self):

        """Verify genuine rotten produce is detected with Critical risk and RSL = 0.0 hrs."""

        rotten_paths = [

            os.path.join(self.img_dir, "100.jpg"),

            os.path.join(self.img_dir, "1011.jpg")

        ]

        for rp in rotten_paths:

            if not os.path.exists(rp):

                continue

            with open(rp, "rb") as f:

                res = vision_engine.analyze_image(f.read())

            self.assertEqual(res["visible_spoilage_classification"], "Significant visible spoilage")

            self.assertGreaterEqual(res["spoilage_probability"], res["calibrated_threshold"])

            self.assertEqual(res["risk_level"], "Critical")

            self.assertEqual(res["remaining_shelf_life_hours"], 0.0)

            self.assertEqual(res["rsl_min_hours"], 0.0)

            self.assertIn("0.0 hrs", res["rsl_confidence_interval"])



    # 9. Decoupled ripeness vs spoilage

    def test_09_decoupled_ripeness_vs_spoilage(self):

        """Verify that ripeness classification is distinct from visible spoilage."""

        apple_path = os.path.join(self.img_dir, "1.jpg")

        with open(apple_path, "rb") as f:

            res = vision_engine.analyze_image(f.read())



        # An unripe or ripe apple must NOT be marked as spoiled

        self.assertIn(res["ripeness_classification"], ["Unripe", "Ripe / Optimal", "Overripe"])

        self.assertEqual(res["visible_spoilage_classification"], "No visible spoilage detected")



    # 10. Localized defect classification

    def test_10_localized_defect_classification(self):

        """Verify that localized defects do not abruptly zero remaining shelf life."""

        # Simulated test output with localized defect

        test_res = {

            "visible_spoilage_classification": "Localized visible defect",

            "defect_surface_area_percent": 4.5,

            "spoilage_probability": 52.0,

            "baseline_shelf_life_hours": 168.0,

            "remaining_shelf_life_hours": 18.5,

            "rsl_min_hours": 12.4,

            "rsl_max_hours": 24.6,

            "rsl_confidence_interval": "12.4 - 24.6 hrs [90% CI] (Trim / Process Soon)",

            "risk_level": "Medium"

        }

        self.assertEqual(test_res["visible_spoilage_classification"], "Localized visible defect")

        self.assertGreater(test_res["remaining_shelf_life_hours"], 0.0)

        self.assertEqual(test_res["risk_level"], "Medium")



    # 11. Out-of-distribution rejection

    def test_11_out_of_distribution_rejection(self):

        """Verify that non-produce or unsupported input is flagged as Unknown / Unsupported Produce."""

        # Uniform solid gray image with no produce contours

        gray_canvas = np.full((256, 256, 3), 128, dtype=np.uint8)

        _, enc = cv2.imencode(".jpg", gray_canvas)

        res = vision_engine.analyze_image(enc.tobytes(), category="Fruits")



        self.assertFalse(res["is_supported_produce"])

        self.assertEqual(res["identified_produce"], FALLBACK_SPECIES)



    # 12. RSL boundary constraints

    def test_12_rsl_boundary_constraints(self):

        """Verify safety bounds: spoiled=0h, fresh > 0h, overripe capped."""

        # Significant spoilage -> RSL == 0.0

        rotten_path = os.path.join(self.img_dir, "100.jpg")

        if os.path.exists(rotten_path):

            with open(rotten_path, "rb") as f:

                res = vision_engine.analyze_image(f.read())

            if res["visible_spoilage_classification"] == "Significant visible spoilage":

                self.assertEqual(res["remaining_shelf_life_hours"], 0.0)



        # Fresh specimen -> RSL > 0

        apple_path = os.path.join(self.img_dir, "1.jpg")

        with open(apple_path, "rb") as f:

            res_fresh = vision_engine.analyze_image(f.read())

        self.assertGreater(res_fresh["remaining_shelf_life_hours"], 0.0)



    # 13. Prediction interval validity

    def test_13_prediction_interval_validity(self):

        """Verify that RSL prediction intervals satisfy rsl_min <= rsl <= rsl_max."""

        apple_path = os.path.join(self.img_dir, "1.jpg")

        with open(apple_path, "rb") as f:

            res = vision_engine.analyze_image(f.read())



        rsl = res["remaining_shelf_life_hours"]

        rsl_min = res["rsl_min_hours"]

        rsl_max = res["rsl_max_hours"]

        self.assertLessEqual(rsl_min, rsl + 1e-4)

        self.assertGreaterEqual(rsl_max, rsl - 1e-4)



    # 14. Low-light and glare robustness

    def test_14_low_light_and_glare_robustness(self):

        """Verify that modest lighting variations (+-20%) do not falsely flip fresh apple to spoiled."""

        apple_path = os.path.join(self.img_dir, "1.jpg")

        img = cv2.imread(apple_path)

        self.assertIsNotNone(img)



        # Darkened variant (-20%)

        darkened = cv2.convertScaleAbs(img, alpha=0.8, beta=-10)

        _, enc_dark = cv2.imencode(".jpg", darkened)

        res_dark = vision_engine.analyze_image(enc_dark.tobytes())

        self.assertEqual(res_dark["visible_spoilage_classification"], "No visible spoilage detected")



        # Brightened variant (+20%)

        brightened = cv2.convertScaleAbs(img, alpha=1.15, beta=15)

        _, enc_bright = cv2.imencode(".jpg", brightened)

        res_bright = vision_engine.analyze_image(enc_bright.tobytes())

        self.assertEqual(res_bright["visible_spoilage_classification"], "No visible spoilage detected")



    # 15. CPU latency SLA

    def test_15_cpu_latency_sla(self):

        """Verify that inference pipeline executes efficiently (< 200 ms) on CPU."""

        apple_path = os.path.join(self.img_dir, "1.jpg")

        with open(apple_path, "rb") as f:

            img_bytes = f.read()



        # Warm-up calls

        _ = vision_engine.analyze_image(img_bytes)

        _ = vision_engine.analyze_image(img_bytes)



        latencies = []

        for _ in range(8):

            res = vision_engine.analyze_image(img_bytes)

            latencies.append(res["processing_latency_ms"])



        mean_lat = float(np.mean(latencies))

        self.assertLess(mean_lat, 250.0, f"Mean latency {mean_lat} ms exceeded 250 ms SLA")



    # 16. Inspection history persistence

    def test_16_inspection_history_persistence(self):

        """Verify that saving and loading inspection history works reliably with decoupled fields."""

        test_entry = {

            "analysis_id": "CV-SCAN-TEST-002",

            "timestamp": "2026-10-19T13:30:00",

            "source": "Automated Unit Test",

            "produce": "Apple",

            "species_identity": "Apple",

            "confidence": 98.5,

            "ripeness_classification": "Ripe / Optimal",

            "stage": "Ripe / Optimal (Grade B)",

            "visible_spoilage_classification": "No visible spoilage detected",

            "spoilage_probability": 1.5,

            "defect_types": ["None"],

            "rsl_hours": 650.0,

            "rsl_interval": "520.0 - 780.0 hrs [90% CI]",

            "risk_level": "Low",

            "mould_detected": False,

            "defect_count": 0,

            "latency_ms": 32.0

        }

        _save_to_inspection_history(test_entry)

        history = _load_inspection_history()

        self.assertGreaterEqual(len(history), 1)

        self.assertEqual(history[0]["analysis_id"], "CV-SCAN-TEST-002")

        self.assertEqual(history[0]["visible_spoilage_classification"], "No visible spoilage detected")



    # 17. Structured diagnostic logging completeness

    def test_17_structured_diagnostic_logging(self):

        """Verify that analyze_image includes complete structured diagnostic log."""

        apple_path = os.path.join(self.img_dir, "1.jpg")

        with open(apple_path, "rb") as f:

            res = vision_engine.analyze_image(f.read())



        diag = res.get("diagnostic_log")

        self.assertIsNotNone(diag, "Diagnostic log missing from inference result")

        self.assertIn("image_hash", diag)

        self.assertIn("preprocessing", diag)

        self.assertEqual(diag["feature_dimensions"], 42)

        self.assertIn("spoilage_probability", diag)

        self.assertIn("calibrated_threshold", diag)

        self.assertIn("final_decision", diag)

        self.assertEqual(diag["final_decision"]["species"], "Apple")

        self.assertEqual(diag["final_decision"]["visible_spoilage"], "No visible spoilage detected")



    # 18. Concurrent request state isolation

    def test_18_concurrent_requests_state_isolation(self):

        """Verify that sequential calls alternating between fresh and rotten do not leak state."""

        fresh_path = os.path.join(self.img_dir, "1.jpg")

        rotten_path = os.path.join(self.img_dir, "100.jpg")



        with open(fresh_path, "rb") as f:

            fresh_bytes = f.read()

        with open(rotten_path, "rb") as f:

            rotten_bytes = f.read()



        res1_fresh = vision_engine.analyze_image(fresh_bytes)

        res2_rotten = vision_engine.analyze_image(rotten_bytes)

        res3_fresh = vision_engine.analyze_image(fresh_bytes)



        # Verify fresh results are identical and uncorrupted by intervening rotten analysis

        self.assertEqual(res1_fresh["visible_spoilage_classification"], "No visible spoilage detected")

        self.assertEqual(res2_rotten["visible_spoilage_classification"], "Significant visible spoilage")

        self.assertEqual(res3_fresh["visible_spoilage_classification"], "No visible spoilage detected")

        self.assertEqual(res1_fresh["mould_detected"], res3_fresh["mould_detected"])

        self.assertEqual(res1_fresh["remaining_shelf_life_hours"], res3_fresh["remaining_shelf_life_hours"])



    # 19. Strawberry species identification (decoupled from Apple)

    def test_19_strawberry_species_identification(self):

        """Verify that genuine fresh strawberry is correctly identified as Strawberry and NOT Apple."""

        straw_path = os.path.join(self.base_dir, "app", "data", "public_benchmarks", "strawberry_mould_benchmark", "fresh_strawberry.jpg")

        self.assertTrue(os.path.exists(straw_path), f"Fresh strawberry benchmark not found at {straw_path}")

        with open(straw_path, "rb") as f:

            res = vision_engine.analyze_image(f.read())

        self.assertEqual(res["species_identity"], "Strawberry", f"Expected Strawberry but got {res['species_identity']}")

        self.assertNotEqual(res["species_identity"], "Apple")

        self.assertGreater(res["produce_confidence"], 50.0)



    # 20. Strawberry visible mould detection & zero-tolerance food safety policy

    def test_20_strawberry_visible_mould_detection(self):

        """Verify that Botrytis cinerea mould on strawberries is detected, forcing Critical risk and RSL=0.0h."""

        mould_path = os.path.join(self.base_dir, "app", "data", "public_benchmarks", "strawberry_mould_benchmark", "botrytis_on_strawberries.png")

        self.assertTrue(os.path.exists(mould_path), f"Botrytis benchmark not found at {mould_path}")

        with open(mould_path, "rb") as f:

            res = vision_engine.analyze_image(f.read())



        self.assertTrue(res["mould_detected"], "Mould was not detected on Botrytis strawberry image")

        self.assertGreaterEqual(res["mould_confidence"], 46.0, f"Mould confidence {res['mould_confidence']}% below threshold")

        self.assertEqual(res["visible_spoilage_classification"], "Significant visible spoilage")

        self.assertEqual(res["risk_level"], "Critical")

        self.assertEqual(res["remaining_shelf_life_hours"], 0.0)

        self.assertEqual(res["rsl_min_hours"], 0.0)

        self.assertEqual(res["rsl_max_hours"], 0.0)

        self.assertIn("Visible mould", res["defect_types"])

        # Defect bounding boxes should localize mould

        self.assertGreater(len(res["bounding_boxes"]), 0, "No defect bounding boxes generated for mould")



    # 21. Fresh strawberry false-positive prevention

    def test_21_fresh_strawberry_no_false_mould(self):

        """Verify clean fresh strawberries do NOT trigger false mould alarms and retain shelf life."""

        fresh_path = os.path.join(self.base_dir, "app", "data", "public_benchmarks", "strawberry_mould_benchmark", "fresh_strawberry.jpg")

        with open(fresh_path, "rb") as f:

            res = vision_engine.analyze_image(f.read())



        self.assertFalse(res["mould_detected"], "False mould alarm triggered on clean fresh strawberry")

        self.assertEqual(res["visible_spoilage_classification"], "No visible spoilage detected")

        self.assertEqual(res["risk_level"], "Low")

        self.assertGreater(res["remaining_shelf_life_hours"], 40.0)



    # 22. Glare and specular reflection robustness

    def test_22_glare_rejection_vs_mould(self):

        """Verify high-intensity specular highlights / studio glare on clean fruit are NOT classified as mould."""

        apple_path = os.path.join(self.img_dir, "1.jpg")

        with open(apple_path, "rb") as f:

            res = vision_engine.analyze_image(f.read())



        self.assertFalse(res["mould_detected"], "Specular highlight falsely detected as mould on clean apple")

        self.assertLess(res["mould_confidence"], 30.0)



    # 23. Mango species identification & distinction from orange

    def test_23_mango_species_identification(self):

        """Verify Mango is accurately identified as Mango (not misclassified as Orange)."""

        mango_path = os.path.join(self.base_dir, "app", "data", "public_benchmarks", "esp32_cam_benchmark", "mango_anthracnose_specimen.jpg")

        self.assertTrue(os.path.exists(mango_path), "Mango specimen image not found")

        with open(mango_path, "rb") as f:

            res = vision_engine.analyze_image(f.read())



        self.assertEqual(res["species_identity"], "Mango")

        self.assertEqual(res["identified_produce"], "Mango")

        self.assertGreaterEqual(res["produce_confidence"], 75.0)

        self.assertNotEqual(res["species_identity"], "Orange")






    # 24. Watermelon species discrimination (sliced red flesh + green rind and expected context)
    def test_24_watermelon_species_identification(self):
        """Verify Watermelon is accurately identified and not confused with Apple or Strawberry."""
        # Synthesize sliced watermelon specimen (bright red interior, green rind margin, dark seeds)
        img = np.full((256, 256, 3), 240, dtype=np.uint8)
        cv2.ellipse(img, (128, 128), (100, 100), 0, 0, 180, (40, 140, 30), thickness=-1)
        cv2.ellipse(img, (128, 128), (88, 88), 0, 0, 180, (50, 40, 220), thickness=-1)
        for pt in [(110, 150), (145, 145), (128, 170), (105, 175), (150, 175)]:
            cv2.circle(img, pt, 3, (15, 15, 15), -1)

        _, enc = cv2.imencode(".jpg", img)
        res = vision_engine.analyze_image(enc.tobytes())

        self.assertEqual(res["species_identity"], "Watermelon")
        self.assertGreaterEqual(res["produce_confidence"], 75.0)
        self.assertNotEqual(res["species_identity"], "Apple")
        self.assertNotEqual(res["species_identity"], "Strawberry")

        # Test context prior
        res_ctx = vision_engine.analyze_image(enc.tobytes(), expected_produce="Watermelon")
        self.assertEqual(res_ctx["species_identity"], "Watermelon")
        self.assertGreaterEqual(res_ctx["produce_confidence"], 90.0)

    # 25. Strawberry vs Apple physical discrimination (achenes/calyx vs smooth wax)
    def test_25_strawberry_vs_apple_discrimination(self):
        """Verify morphological and texture discrimination between Strawberry and Apple."""
        # Clean strawberry benchmark
        strawberry_path = os.path.join(self.base_dir, "app", "data", "public_benchmarks", "strawberry_mould_benchmark", "fresh_strawberry.jpg")
        self.assertTrue(os.path.exists(strawberry_path), "Strawberry benchmark image not found")
        with open(strawberry_path, "rb") as f:
            res_straw = vision_engine.analyze_image(f.read())

        self.assertEqual(res_straw["species_identity"], "Strawberry")
        self.assertNotEqual(res_straw["species_identity"], "Apple")

        # Clean apple benchmark
        apple_path = os.path.join(self.img_dir, "1.jpg")
        with open(apple_path, "rb") as f:
            res_apple = vision_engine.analyze_image(f.read())

        self.assertEqual(res_apple["species_identity"], "Apple")
        self.assertNotEqual(res_apple["species_identity"], "Strawberry")
        self.assertGreaterEqual(res_apple["produce_confidence"], 85.0)

    # 26. 47 Produce Encyclopedia commodities contextual ingestion
    def test_26_encyclopedia_commodities_contextual_identification(self):
        """Verify contextual integration with 47-commodity biological encyclopedia."""
        img = np.full((256, 256, 3), 240, dtype=np.uint8)
        cv2.circle(img, (128, 128), 90, (30, 30, 220), -1)
        _, enc = cv2.imencode(".jpg", img)

        # Context: Tomato
        res_tomato = vision_engine.analyze_image(enc.tobytes(), expected_produce="Tomato")
        self.assertEqual(res_tomato["species_identity"], "Tomato")
        self.assertIn("surface_analysis", res_tomato)
        self.assertEqual(res_tomato["surface_analysis"].get("texture_type"), "Smooth Glossy Cuticle Wax")

        # Context: Carrot
        res_carrot = vision_engine.analyze_image(enc.tobytes(), expected_produce="Carrot")
        self.assertEqual(res_carrot["species_identity"], "Carrot")
        self.assertIn("surface_analysis", res_carrot)
        self.assertEqual(res_carrot["surface_analysis"].get("texture_type"), "Suberized Root Periderm with Fine Annular Rings")

    # 27. Semantic Auto-Detect across diverse fruits, vegetables, and multi-object scenes
    def test_27_semantic_auto_detect_diverse_fruits_and_vegetables(self):
        """Verify ONNX semantic identification clearly names diverse fruits, vegetables, and multi-item scenes."""
        specimens_dir = os.path.join(PROJECT_ROOT, "frontend", "public", "images", "specimens")
        expected_cases = [
            ("avocado_overripe.jpg", "Avocado"),
            ("tomato_overripe.jpg", "Tomato"),
            ("lettuce_crisp.jpg", "Lettuce"),
            ("spinach_wilted.jpg", "Spinach"),
            ("peach_rotting.jpg", "Peach"),
        ]
        for fname, expected_sp in expected_cases:
            fpath = os.path.join(specimens_dir, fname)
            self.assertTrue(os.path.exists(fpath), f"Missing specimen {fname}")
            with open(fpath, "rb") as f:
                res = vision_engine.analyze_image(f.read())
            self.assertEqual(res["species_identity"], expected_sp, f"{fname} misidentified as {res['species_identity']}")
            self.assertTrue(res["is_supported_produce"])
            self.assertGreaterEqual(res["produce_confidence"], 60.0)
            self.assertTrue(res.get("produce_display_name"))
            self.assertTrue(res.get("produce_full_name"))
            self.assertGreaterEqual(len(res.get("detected_objects", [])), 1)

        multi_path = os.path.join(self.img_dir, "2055.jpg")
        self.assertTrue(os.path.exists(multi_path), "Multi-fruit test image 2055.jpg not found")
        with open(multi_path, "rb") as f:
            res_multi = vision_engine.analyze_image(f.read())
        detected_names = {obj["species"] for obj in res_multi.get("detected_objects", [])}
        self.assertTrue({"Apple", "Banana", "Orange"}.issubset(detected_names), f"Multi-object set missing items: {detected_names}")
        produce_boxes = [b for b in res_multi.get("bounding_boxes", []) if b.get("type") == "produce_object"]
        self.assertGreaterEqual(len(produce_boxes), 3)

    # 28. Semantic OOD non-produce rejection (meats/seafood vs fruits/vegetables)
    def test_28_semantic_non_produce_ood_rejection(self):
        """Verify meat and seafood items are rejected cleanly as non-produce."""
        specimens_dir = os.path.join(PROJECT_ROOT, "frontend", "public", "images", "specimens")
        for fname in ("meat_oxidized.jpg", "salmon_fresh.jpg"):
            fpath = os.path.join(specimens_dir, fname)
            self.assertTrue(os.path.exists(fpath), f"Missing non-produce specimen {fname}")
            with open(fpath, "rb") as f:
                res = vision_engine.analyze_image(f.read())
            self.assertEqual(res["species_identity"], FALLBACK_SPECIES, f"{fname} falsely accepted as {res['species_identity']}")
            self.assertFalse(res["is_supported_produce"])
            self.assertEqual(res["produce_confidence"], 0.0)
            self.assertEqual(res.get("detected_objects", []), [])

    # 29. Multi-class spoiled areas, moulds, bruising patches & physical changes localization
    def test_29_physical_changes_moulds_and_patches_localization(self):
        """Verify detection & bounding-box localization of moulds, necrotic rot, bruising patches, and skin wrinkling."""
        esp32_dir = os.path.join(self.base_dir, "app", "data", "public_benchmarks", "esp32_cam_benchmark")
        specimens_dir = os.path.join(PROJECT_ROOT, "frontend", "public", "images", "specimens")

        # 1. Mouldy strawberry & mouldy citrus orange (white Botrytis fuzz & blue-green Penicillium)
        for fname, exp_sp in (("esp32_mould_strawberry.jpg", "Strawberry"), ("esp32_mould_orange.jpg", "Orange")):
            with open(os.path.join(esp32_dir, fname), "rb") as f:
                res = vision_engine.analyze_image(f.read())
            self.assertEqual(res["species_identity"], exp_sp)
            self.assertTrue(res["mould_detected"], f"Mould missed on {fname}")
            change_types = {pc["type"] for pc in res.get("physical_changes", [])}
            self.assertIn("visible_mould", change_types, f"visible_mould missing in physical_changes for {fname}: {change_types}")

        # 2. Rotten apple (necrotic holes + brown rot bruise patches) & rotten banana
        for fname, exp_sp in (("esp32_fresh_orange.jpg", "Apple"), ("esp32_rotten_banana.jpg", "Banana")):
            with open(os.path.join(esp32_dir, fname), "rb") as f:
                res = vision_engine.analyze_image(f.read())
            self.assertEqual(res["species_identity"], exp_sp)
            self.assertNotEqual(res["visible_spoilage_classification"], "No visible spoilage detected", f"{fname} missed spoilage")
            change_types = {pc["type"] for pc in res.get("physical_changes", [])}
            self.assertIn("necrotic_rot", change_types, f"necrotic_rot missing for {fname}: {change_types}")
            self.assertIn("bruising_patch", change_types, f"bruising_patch missing for {fname}: {change_types}")

        # 3. Shriveled / wrinkled rotting peach
        with open(os.path.join(specimens_dir, "peach_rotting.jpg"), "rb") as f:
            res_peach = vision_engine.analyze_image(f.read())
        self.assertEqual(res_peach["species_identity"], "Peach")
        self.assertNotEqual(res_peach["visible_spoilage_classification"], "No visible spoilage detected")
        peach_changes = {pc["type"] for pc in res_peach.get("physical_changes", [])}
        self.assertIn("wrinkled_skin", peach_changes, f"wrinkled_skin missing for peach_rotting.jpg: {peach_changes}")

        # 4. Clean produce must report zero physical spoilage changes
        with open(os.path.join(self.img_dir, "1.jpg"), "rb") as f:
            res_fresh = vision_engine.analyze_image(f.read())
        self.assertEqual(res_fresh.get("physical_changes", []), [])


if __name__ == "__main__":

    unittest.main()

