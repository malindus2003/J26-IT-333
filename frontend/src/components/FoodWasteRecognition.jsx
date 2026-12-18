import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { Camera, Upload, Check, Save, X, ImageIcon } from 'lucide-react';

const card = 'rounded-2xl border border-slate-200/70 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900';
const muted = 'text-slate-500 dark:text-slate-400';
const primaryButton =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-200 active:scale-95 hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';
const secondaryButton =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-all duration-200 active:scale-95 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';

// Display names. The classes actually available come from the loaded model
// (/api/waste/ai/status); IDs differ between model versions, so match by name.
const LABELS = {
  rice: 'Rice',
  kottu: 'Kottu',
  noodles: 'Noodles',
  chicken: 'Chicken',
  whole_mango: 'Whole mango',
  mango_flesh: 'Mango flesh',
  mango_peel: 'Mango peel',
  whole_banana: 'Whole banana',
  banana_peels: 'Banana peels',
};
const prettify = (name) => LABELS[name] || name.replace(/_/g, ' ').replace(/^\w/, (l) => l.toUpperCase());

export default function FoodWasteRecognition() {
  const [modelStatus, setModelStatus] = useState(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [confidenceThreshold, setConfidenceThreshold] = useState(0.5);
  const [isDetecting, setIsDetecting] = useState(false);
  const [results, setResults] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);

  // Per-detection review state
  const [corrections, setCorrections] = useState({});
  const [savingCorrectionIdx, setSavingCorrectionIdx] = useState(null);

  // Saving a waste record
  const [isConfirmSaveOpen, setIsConfirmSaveOpen] = useState(false);
  const [manualWeightInput, setManualWeightInput] = useState('');
  const [saveSuccessMsg, setSaveSuccessMsg] = useState(null);
  const [isSavingRecord, setIsSavingRecord] = useState(false);

  // Camera (never starts on its own)
  const [useCamera, setUseCamera] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [displayedImgSize, setDisplayedImgSize] = useState({ width: 0, height: 0 });

  // Classes of the loaded model, with the model's own IDs.
  const activeClasses = modelStatus?.classes
    ? Object.entries(modelStatus.classes).map(([id, name]) => ({ id: parseInt(id, 10), name, label: prettify(name) }))
    : [];

  useEffect(() => {
    fetchModelStatus();
  }, []);

  const fetchModelStatus = async () => {
    try {
      setStatusLoading(true);
      const res = await axios.get('http://localhost:8000/api/waste/ai/status');
      setModelStatus(res.data);
    } catch (err) {
      console.warn('Could not fetch model status from backend:', err);
      setModelStatus(null);
    } finally {
      setStatusLoading(false);
    }
  };

  const resetResults = () => {
    setResults(null);
    setErrorMsg(null);
    setSaveSuccessMsg(null);
    setCorrections({});
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please choose an image file (.jpg, .png or .webp).');
      return;
    }
    stopCamera();
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    resetResults();
    e.target.value = '';
  };

  const startCamera = async () => {
    try {
      setErrorMsg(null);
      setUseCamera(true);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'environment' },
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
        setCameraActive(true);
      }
    } catch (err) {
      console.error('Camera access error:', err);
      setErrorMsg('Could not open the camera. Check your browser’s camera permission.');
      setUseCamera(false);
      setCameraActive(false);
    }
  };

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      videoRef.current.srcObject.getTracks().forEach((track) => track.stop());
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setUseCamera(false);
  };

  const captureFrame = () => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], 'camera_capture.jpg', { type: 'image/jpeg' });
        setSelectedFile(file);
        setPreviewUrl(URL.createObjectURL(file));
        stopCamera();
        resetResults();
      },
      'image/jpeg',
      0.95
    );
  };

  const runDetection = async () => {
    if (!selectedFile) {
      setErrorMsg('Choose a photo or take one with the camera first.');
      return;
    }
    setIsDetecting(true);
    resetResults();
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      const res = await axios.post(
        `http://localhost:8000/api/waste/classify?confidence=${confidenceThreshold}`,
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );
      setResults(res.data);
    } catch (err) {
      console.error('Detection request failed:', err);
      setErrorMsg(
        err.response?.data?.detail ||
          (err.response?.status === 503
            ? 'The detection model is not available on the server.'
            : 'Detection failed. Check that the backend is running.')
      );
    } finally {
      setIsDetecting(false);
    }
  };

  const handleImageLoaded = (e) => {
    setDisplayedImgSize({ width: e.target.clientWidth, height: e.target.clientHeight });
  };

  const modelVersion = () => results?.model_version || modelStatus?.model_version || 'food-waste-yolo-v1';

  const handleConfirmPrediction = async (det, idx) => {
    setSavingCorrectionIdx(idx);
    try {
      await axios.post('http://localhost:8000/api/waste/corrections', {
        original_class_id: det.class_id,
        original_class_name: det.class_name,
        original_confidence: det.confidence,
        corrected_class_id: det.class_id,
        corrected_class_name: det.class_name,
        status: 'confirmed',
        model_version: modelVersion(),
        notes: 'Operator confirmed correct classification',
      });
      setCorrections((prev) => ({ ...prev, [idx]: { status: 'confirmed', correctedName: prettify(det.class_name) } }));
    } catch (err) {
      console.error('Failed to save confirmation:', err);
    } finally {
      setSavingCorrectionIdx(null);
    }
  };

  const handleCorrectPrediction = async (det, idx, correctedClass) => {
    setSavingCorrectionIdx(idx);
    try {
      const isUnsupported = correctedClass === 'unsupported';
      const classObj = activeClasses.find((c) => c.name === correctedClass);
      await axios.post('http://localhost:8000/api/waste/corrections', {
        original_class_id: det.class_id,
        original_class_name: det.class_name,
        original_confidence: det.confidence,
        corrected_class_id: isUnsupported ? null : classObj?.id,
        corrected_class_name: isUnsupported ? 'unsupported' : classObj?.name || correctedClass,
        status: 'corrected',
        model_version: modelVersion(),
        notes: `Operator corrected ${det.class_name} -> ${correctedClass}`,
      });
      setCorrections((prev) => ({
        ...prev,
        [idx]: { status: 'corrected', correctedName: isUnsupported ? 'Other' : classObj?.label || correctedClass },
      }));
    } catch (err) {
      console.error('Failed to save correction:', err);
    } finally {
      setSavingCorrectionIdx(null);
    }
  };

  const handleSaveWasteRecord = async () => {
    if (!results || results.detections.length === 0) return;
    setIsSavingRecord(true);
    try {
      await axios.post('http://localhost:8000/api/waste/corrections', {
        original_class_id: results.detections[0].class_id,
        original_class_name: results.detections.map((d) => d.class_name).join(', '),
        original_confidence: results.detections[0].confidence,
        corrected_class_name: results.detections.map((d) => d.class_name).join(', '),
        status: 'confirmed',
        model_version: results.model_version,
        notes: `Confirmed waste entry: ${results.detections.length} items detected. Measured weight: ${manualWeightInput || 'Pending load cell'} kg`,
      });
      setSaveSuccessMsg(`Saved a waste record with ${results.detections.length} item${results.detections.length === 1 ? '' : 's'}.`);
      setIsConfirmSaveOpen(false);
      setManualWeightInput('');
    } catch (err) {
      console.error('Failed to save waste record:', err);
      setErrorMsg('Could not save the waste record.');
    } finally {
      setIsSavingRecord(false);
    }
  };

  // ---- Model line shown in the header ----
  const modelReady = Boolean(modelStatus?.is_loaded);
  const testScore = modelStatus?.provenance?.test_mAP50;

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">Food scanner</h3>
          <p className={`mt-0.5 text-sm ${muted}`}>
            {activeClasses.length > 0
              ? `Finds ${activeClasses.map((c) => c.label.toLowerCase()).join(', ')} in a photo of the bin.`
              : 'Upload a photo of the bin to see what food it contains.'}
          </p>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <span
            className={`h-2 w-2 rounded-full ${
              statusLoading ? 'bg-slate-300' : modelReady ? 'bg-emerald-500' : 'bg-amber-500'
            }`}
          />
          <span className={muted}>{statusLoading ? 'Checking model…' : modelReady ? 'Model ready' : 'Model unavailable'}</span>
        </div>
      </header>

      {/* Main */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        {/* Photo */}
        <section className={`${card} overflow-hidden lg:col-span-3`}>
          {useCamera ? (
            <div className="bg-black">
              <video ref={videoRef} className="max-h-[460px] w-full object-contain" autoPlay playsInline muted />
              <canvas ref={canvasRef} className="hidden" />
              <div className="flex justify-center gap-3 bg-slate-900 p-3">
                <button type="button" onClick={captureFrame} disabled={!cameraActive} className={primaryButton}>
                  <Camera className="h-4 w-4" /> Take photo
                </button>
                <button type="button" onClick={stopCamera} className={secondaryButton}>
                  Cancel
                </button>
              </div>
            </div>
          ) : previewUrl ? (
            <div>
              <div className="flex items-center justify-center bg-slate-50 dark:bg-slate-950">
                <div className="relative inline-block max-w-full">
                  <img
                    src={previewUrl}
                    alt="Selected bin photo"
                    className="block max-h-[460px] w-auto object-contain"
                    onLoad={handleImageLoaded}
                  />
                  {results?.detections && results.image_dimensions && displayedImgSize.width > 0 &&
                    results.detections.map((det, idx) => {
                      const scaleX = displayedImgSize.width / results.image_dimensions.width;
                      const scaleY = displayedImgSize.height / results.image_dimensions.height;
                      const { x1, y1, x2, y2 } = det.bounding_box;
                      const name = corrections[idx]?.status === 'corrected' ? corrections[idx].correctedName : prettify(det.class_name);
                      return (
                        <div
                          key={idx}
                          style={{ position: 'absolute', left: x1 * scaleX, top: y1 * scaleY, width: (x2 - x1) * scaleX, height: (y2 - y1) * scaleY }}
                          className="pointer-events-none border-2 border-emerald-400"
                        >
                          <span className="absolute -top-6 left-0 whitespace-nowrap rounded bg-emerald-600 px-1.5 py-0.5 text-[11px] font-medium text-white">
                            {name} {Math.round(det.confidence * 100)}%
                          </span>
                        </div>
                      );
                    })}
                </div>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-4 py-2.5 text-sm dark:border-slate-800">
                <span className={`truncate ${muted}`}>{selectedFile?.name}</span>
                <div className="flex shrink-0 gap-4">
                  <label className="cursor-pointer font-medium text-emerald-700 hover:underline dark:text-emerald-400">
                    Change photo
                    <input type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
                  </label>
                  <button type="button" onClick={startCamera} className="font-medium text-emerald-700 hover:underline dark:text-emerald-400">
                    Use camera
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex min-h-[320px] flex-col items-center justify-center gap-4 p-8 text-center">
              <div className="rounded-full bg-slate-100 p-3 dark:bg-slate-800">
                <ImageIcon className={`h-6 w-6 ${muted}`} />
              </div>
              <p className={`text-sm ${muted}`}>Choose a photo of the bin to get started.</p>
              <div className="flex flex-wrap justify-center gap-3">
                <label className={`${primaryButton} cursor-pointer`}>
                  <Upload className="h-4 w-4" /> Upload photo
                  <input type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
                </label>
                <button type="button" onClick={startCamera} className={secondaryButton}>
                  <Camera className="h-4 w-4" /> Use camera
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Controls and results */}
        <section className="space-y-4 lg:col-span-2">
          <div className={`${card} space-y-4 p-5`}>
            <div>
              <div className="flex justify-between text-sm">
                <label htmlFor="confidence" className="font-medium text-slate-800 dark:text-slate-200">
                  Minimum confidence
                </label>
                <span className="tabular-nums text-slate-900 dark:text-white">{Math.round(confidenceThreshold * 100)}%</span>
              </div>
              <input
                id="confidence"
                type="range"
                min="0.10"
                max="0.95"
                step="0.05"
                value={confidenceThreshold}
                onChange={(e) => setConfidenceThreshold(parseFloat(e.target.value))}
                className="mt-2 h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-emerald-600 dark:bg-slate-800"
              />
            </div>
            <button type="button" onClick={runDetection} disabled={!selectedFile || isDetecting} className={`${primaryButton} w-full`}>
              {isDetecting ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  Detecting…
                </>
              ) : (
                'Detect food'
              )}
            </button>
          </div>

          {errorMsg && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-400">
              {errorMsg}
            </p>
          )}
          {saveSuccessMsg && (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
              {saveSuccessMsg}
            </p>
          )}

          {results && (
            <div className={`${card} p-5`}>
              <div className="flex items-baseline justify-between">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {results.detections.length === 0
                    ? 'Nothing found'
                    : `${results.detections.length} item${results.detections.length === 1 ? '' : 's'} found`}
                </h4>
                <span className={`text-xs tabular-nums ${muted}`}>{Math.round(results.inference_time_ms)} ms</span>
              </div>

              {results.detections.length === 0 ? (
                <p className={`mt-2 text-sm ${muted}`}>
                  Nothing above {Math.round(confidenceThreshold * 100)}% confidence. Try a lower setting or a closer photo.
                </p>
              ) : (
                <>
                  <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                    {results.detections.map((det, idx) => {
                      const state = corrections[idx];
                      return (
                        <li key={idx} className="space-y-2 py-3">
                          <div className="flex items-center justify-between gap-2 text-sm">
                            <span className="font-medium text-slate-900 dark:text-white">
                              {state?.status === 'corrected' ? state.correctedName : prettify(det.class_name)}
                            </span>
                            <span className={`tabular-nums ${muted}`}>{Math.round(det.confidence * 100)}%</span>
                          </div>
                          {state ? (
                            <span className="inline-block rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              {state.status === 'confirmed' ? 'Confirmed' : 'Corrected'}
                            </span>
                          ) : (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleConfirmPrediction(det, idx)}
                                disabled={savingCorrectionIdx === idx}
                                className="inline-flex items-center gap-1 rounded-md border border-emerald-200 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50 disabled:opacity-50 dark:border-emerald-500/30 dark:text-emerald-400 dark:hover:bg-emerald-500/10"
                              >
                                <Check className="h-3 w-3" /> Correct
                              </button>
                              <select
                                defaultValue=""
                                disabled={savingCorrectionIdx === idx}
                                onChange={(e) => e.target.value && handleCorrectPrediction(det, idx, e.target.value)}
                                aria-label="Change class"
                                className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                              >
                                <option value="" disabled>
                                  Change…
                                </option>
                                {activeClasses
                                  .filter((c) => c.name !== det.class_name)
                                  .map((c) => (
                                    <option key={c.id} value={c.name}>
                                      {c.label}
                                    </option>
                                  ))}
                                <option value="unsupported">Other</option>
                              </select>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                  <button type="button" onClick={() => setIsConfirmSaveOpen(true)} className={`${primaryButton} mt-3 w-full`}>
                    <Save className="h-4 w-4" /> Save as waste record
                  </button>
                </>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Model details (collapsed) */}
      <details className={`${card} px-5 py-3 text-sm`}>
        <summary className="cursor-pointer select-none font-medium text-slate-700 dark:text-slate-300">Model details</summary>
        <dl className="mt-3 grid grid-cols-1 gap-x-8 gap-y-2 sm:grid-cols-2">
          <div className="flex justify-between gap-3">
            <dt className={muted}>Model</dt>
            <dd className="truncate text-slate-800 dark:text-slate-200">{modelStatus?.weights_filename || 'Not loaded'}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className={muted}>Runs on</dt>
            <dd className="text-slate-800 dark:text-slate-200">{modelStatus?.device || '—'}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className={muted}>Test score (mAP50)</dt>
            <dd className="tabular-nums text-slate-800 dark:text-slate-200">
              {testScore != null ? `${(testScore * 100).toFixed(1)}%` : 'Not reported'}
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className={muted}>Classes</dt>
            <dd className="text-slate-800 dark:text-slate-200">{activeClasses.length || '—'}</dd>
          </div>
        </dl>
        <p className={`mt-3 text-xs ${muted}`}>
          Prototype trained on a small dataset and tested on a small set of photos. Not yet checked on real bin-camera photos.
        </p>
      </details>

      {/* Save dialog */}
      {isConfirmSaveOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className={`${card} w-full max-w-md space-y-4 p-6 shadow-xl`}>
            <div className="flex items-center justify-between">
              <h4 className="text-base font-semibold text-slate-900 dark:text-white">Save waste record</h4>
              <button
                type="button"
                onClick={() => setIsConfirmSaveOpen(false)}
                aria-label="Close"
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm dark:divide-slate-800 dark:border-slate-800">
              {results?.detections.map((d, i) => (
                <li key={i} className="flex justify-between px-3 py-2">
                  <span className="text-slate-800 dark:text-slate-200">{prettify(d.class_name)}</span>
                  <span className={`tabular-nums ${muted}`}>{Math.round(d.confidence * 100)}%</span>
                </li>
              ))}
            </ul>

            <div>
              <label htmlFor="weight" className="block text-sm font-medium text-slate-800 dark:text-slate-200">
                Measured weight (kg)
              </label>
              <input
                id="weight"
                type="number"
                step="0.1"
                min="0.1"
                placeholder="e.g. 1.2"
                value={manualWeightInput}
                onChange={(e) => setManualWeightInput(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <p className={`mt-1.5 text-xs ${muted}`}>The photo can’t give weight. Enter the reading from the load cell or scale.</p>
            </div>

            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setIsConfirmSaveOpen(false)} className={secondaryButton}>
                Cancel
              </button>
              <button type="button" onClick={handleSaveWasteRecord} disabled={isSavingRecord} className={primaryButton}>
                {isSavingRecord ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
