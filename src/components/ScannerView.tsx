import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  FlipHorizontal2,
  Flashlight,
  ImagePlus,
  Loader2,
  Plus,
  RotateCcw,
  Shield,
  Sparkles,
  Timer,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useRoomSenseData } from '../hooks/useRoomSenseData';
import { compressImageDataUrl, fileToDataUrl } from '../lib/imageUtils';
import {
  getSavedPrivacyMode,
  runHybridRoomAnalysis,
  setSavedPrivacyMode,
  type ScanStage,
} from '../ml/hybridOrchestrator';
import type { InferencePrivacyMode } from '../ml/types';
import { OfficialLogoCard } from './PWAInstallButton';
import { AnalyzeRoomResponse, DEFAULT_ROOM_WEIGHTS, ROOM_TYPE_LABELS, RoomType } from '../types/roomSense';

interface ScannerViewProps {
  initialRoomId?: string | null;
  onScanComplete: (scanId: string, capturedPreviewDataUrl: string, analysis: AnalyzeRoomResponse) => void;
  onCancel: () => void;
}

export const ScannerView: React.FC<ScannerViewProps> = ({
  initialRoomId,
  onScanComplete,
  onCancel,
}) => {
  const { profile } = useAuth();
  const { rooms, preferences, createRoom, saveScanAnalysis } = useRoomSenseData();

  const [selectedRoomId, setSelectedRoomId] = useState<string>(initialRoomId || rooms[0]?.id || '');
  const [showQuickRoomForm, setShowQuickRoomForm] = useState(false);
  const [newRoomName, setNewRoomName] = useState('My Bedroom');
  const [newRoomType, setNewRoomType] = useState<RoomType>('bedroom');
  const [creatingRoom, setCreatingRoom] = useState(false);

  // Camera & capture state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [cameraConsentAccepted, setCameraConsentAccepted] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  const [capturedRawUrl, setCapturedRawUrl] = useState<string | null>(null);
  const [sourceType, setSourceType] = useState<'camera' | 'upload'>('camera');
  const [savePhotoToHistory, setSavePhotoToHistory] = useState<boolean>(
    profile?.autoSavePhotos ?? true
  );
  const [periodicCaptureOn, setPeriodicCaptureOn] = useState(false);
  const [countdownSec, setCountdownSec] = useState(12);

  const [privacyMode, setPrivacyMode] = useState<InferencePrivacyMode>(() => getSavedPrivacyMode());
  const [scanStage, setScanStage] = useState<ScanStage | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedRoomId && rooms.length > 0) {
      setSelectedRoomId(rooms[0].id);
    }
  }, [rooms, selectedRoomId]);

  const stopCameraTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCameraTracks();
      abortRef.current?.abort();
    };
  }, [stopCameraTracks]);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user' = facingMode) => {
      setCameraError(null);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          'Live camera access is unavailable in this browser context. You can upload a room photograph directly below.'
        );
        return;
      }

      stopCameraTracks();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setCameraActive(true);
        setCameraConsentAccepted(true);

        // Detect hardware torch capability safely
        const track = stream.getVideoTracks()[0];
        const caps = track?.getCapabilities?.() as { torch?: boolean } | undefined;
        setTorchSupported(Boolean(caps?.torch));
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg.toLowerCase().includes('denied') || msg.toLowerCase().includes('permission')) {
          setCameraError(
            'Camera permission was denied. Enable camera access in your browser settings or upload a room photo instead.'
          );
        } else {
          setCameraError(
            'Could not access camera hardware. You can still upload a room photo for full AI analysis.'
          );
        }
      }
    },
    [facingMode, stopCameraTracks]
  );

  const toggleFacingMode = async () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    if (cameraActive) {
      await startCamera(next);
    }
  };

  const toggleTorch = async () => {
    if (!streamRef.current || !torchSupported) return;
    const track = streamRef.current.getVideoTracks()[0];
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const captureVideoFrame = useCallback(() => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    setSourceType('camera');
    setCapturedRawUrl(dataUrl);
    setPeriodicCaptureOn(false);
    stopCameraTracks();
  }, [stopCameraTracks]);

  // Controlled periodic capture timer (only runs when user explicitly enables it)
  useEffect(() => {
    if (!cameraActive || !periodicCaptureOn || capturedRawUrl) return;
    setCountdownSec(12);
    const interval = window.setInterval(() => {
      setCountdownSec((prev) => {
        if (prev <= 1) {
          captureVideoFrame();
          return 12;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [cameraActive, periodicCaptureOn, capturedRawUrl, captureVideoFrame]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAnalysisError(null);
    try {
      const dataUrl = await fileToDataUrl(file);
      setSourceType('upload');
      setCapturedRawUrl(dataUrl);
      stopCameraTracks();
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : 'Unable to load image file.');
    }
    e.target.value = '';
  };

  const handleQuickCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomName.trim()) return;
    setCreatingRoom(true);
    try {
      const id = await createRoom({
        name: newRoomName,
        type: newRoomType,
        description: `${ROOM_TYPE_LABELS[newRoomType]} tracked by RoomSense AI`,
        weights: DEFAULT_ROOM_WEIGHTS,
      });
      setSelectedRoomId(id);
      setShowQuickRoomForm(false);
    } finally {
      setCreatingRoom(false);
    }
  };

  const runAnalysis = async () => {
    const targetRoom = rooms.find((r) => r.id === selectedRoomId);
    if (!targetRoom || !capturedRawUrl) return;

    setAnalyzing(true);
    setScanStage('loading_image');
    setAnalysisError(null);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const compressed = await compressImageDataUrl(capturedRawUrl);
      const { analysis } = await runHybridRoomAnalysis({
        imageDataUrl: compressed.analysisDataUrl,
        mimeType: compressed.mimeType,
        room: targetRoom,
        preferences,
        aiDetailLevel: profile?.aiDetailLevel ?? 'balanced',
        privacyMode,
        signal: controller.signal,
        onStage: setScanStage,
      });

      const scanId = await saveScanAnalysis({
        room: targetRoom,
        sourceType,
        photoSaved: savePhotoToHistory,
        thumbnailDataUrl: savePhotoToHistory ? compressed.thumbnailDataUrl : undefined,
        analysis,
      });

      onScanComplete(scanId, compressed.analysisDataUrl, analysis);
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        setAnalysisError('Scan analysis was cancelled.');
      } else {
        setAnalysisError(err instanceof Error ? err.message : 'Unable to analyze room photo.');
      }
    } finally {
      setAnalyzing(false);
      setScanStage(null);
      abortRef.current = null;
    }
  };

  const handleExit = () => {
    stopCameraTracks();
    abortRef.current?.abort();
    onCancel();
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-8">
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#080E20] dark:text-white">Live Room Vision</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Capture a frame or upload a room photo to evaluate cleanliness, organization, and room memory alignment.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExit}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] text-sm font-medium text-[#080E20] dark:text-white hover:bg-slate-50 dark:hover:bg-[#161F33] transition-colors self-start cursor-pointer"
        >
          <X className="w-4 h-4" />
          <span>Exit Scanner</span>
        </button>
      </div>

      {/* Room Selection Bar */}
      <div className="rounded-2xl border border-slate-200/90 dark:border-[#1E293B] bg-white dark:bg-[#0F1624] p-4 sm:p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex-1 min-w-0">
            <label htmlFor="scanner-room-select" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
              Target Room Profile
            </label>
            {rooms.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <select
                  id="scanner-room-select"
                  value={selectedRoomId}
                  onChange={(e) => setSelectedRoomId(e.target.value)}
                  className="w-full sm:w-auto max-w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-[#F5F7FB] dark:bg-[#070B14] text-sm font-medium text-[#080E20] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                >
                  {rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({ROOM_TYPE_LABELS[r.type]})
                    </option>
                  ))}
                </select>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {preferences.filter((p) => p.roomId === selectedRoomId).length} saved memory items
                </span>
              </div>
            ) : (
              <p className="text-sm text-[#080E20] dark:text-white">
                Create your first room profile (for example, Bedroom) before scanning.
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowQuickRoomForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-[#1E293B] text-xs font-medium text-[#080E20] dark:text-white hover:bg-slate-50 dark:hover:bg-[#161F33] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Room</span>
          </button>
        </div>

        {showQuickRoomForm && (
          <form onSubmit={handleQuickCreateRoom} className="mt-4 pt-4 border-t border-slate-200 dark:border-[#1E293B] grid sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={newRoomName}
              onChange={(e) => setNewRoomName(e.target.value)}
              placeholder="Room name (e.g. Master Bedroom)"
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-[#F5F7FB] dark:bg-[#070B14] text-sm text-[#080E20] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
            <select
              value={newRoomType}
              onChange={(e) => setNewRoomType(e.target.value as RoomType)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-[#F5F7FB] dark:bg-[#070B14] text-sm text-[#080E20] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            >
              {Object.entries(ROOM_TYPE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={creatingRoom}
              className="px-4 py-2 rounded-xl roomsense-gradient-bg text-white text-sm font-semibold cursor-pointer"
            >
              {creatingRoom ? 'Saving...' : 'Create Room'}
            </button>
          </form>
        )}

        <div className="mt-4 pt-4 border-t border-slate-200/80 dark:border-[#1E293B] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="text-slate-600 dark:text-slate-400 font-medium">
            Scan Privacy Mode
          </div>
          <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 rounded-xl bg-[#F5F7FB] dark:bg-[#070B14] w-full sm:w-auto">
            <button
              type="button"
              onClick={() => {
                setPrivacyMode('hybrid');
                setSavedPrivacyMode('hybrid');
              }}
              className={`px-3 py-2 sm:py-1.5 rounded-lg font-medium cursor-pointer transition-colors text-center whitespace-nowrap ${
                privacyMode === 'hybrid'
                  ? 'bg-white dark:bg-[#161F33] text-[#080E20] dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Smart Hybrid
            </button>
            <button
              type="button"
              onClick={() => {
                setPrivacyMode('local-only');
                setSavedPrivacyMode('local-only');
              }}
              className={`px-3 py-2 sm:py-1.5 rounded-lg font-medium cursor-pointer transition-colors text-center whitespace-nowrap ${
                privacyMode === 'local-only'
                  ? 'bg-white dark:bg-[#161F33] text-[#06B6D4] dark:text-[#22D3EE] shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Private On-Device
            </button>
          </div>
        </div>
      </div>

      {/* Main Viewport Stage */}
      <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-[#1E293B] bg-[#080E20] text-white shadow-xl shadow-[#080E20]/10">
        {!capturedRawUrl ? (
          <div className="relative min-h-[380px] md:min-h-[480px] flex flex-col justify-between">
            {/* Live video element */}
            <video
              ref={videoRef}
              playsInline
              muted
              className={`absolute inset-0 w-full h-full object-cover ${cameraActive ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
            />

            {/* Framing Guide Overlay when camera active */}
            {cameraActive && (
              <div className="relative z-10 flex-1 flex flex-col justify-between p-4 md:p-6 pointer-events-none">
                <div className="flex items-center justify-between gap-3">
                  <div className="bg-[#080E20]/80 backdrop-blur-md border border-white/10 px-3 py-1.5 rounded-lg text-xs font-medium">
                    Camera Live · Position bed, floor, or desk clearly inside the frame
                  </div>
                  {periodicCaptureOn && (
                    <div className="roomsense-gradient-bg px-3 py-1.5 rounded-lg text-xs font-mono-tabular font-semibold">
                      Auto-capture in {countdownSec}s
                    </div>
                  )}
                </div>

                {/* Corner reticles */}
                <div className="mx-auto w-full max-w-2xl aspect-[4/3] max-h-[300px] relative my-4">
                  <div className="absolute top-0 left-0 w-7 h-7 border-t-2 border-l-2 border-[#7C3AED] rounded-tl-lg" />
                  <div className="absolute top-0 right-0 w-7 h-7 border-t-2 border-r-2 border-[#2563EB] rounded-tr-lg" />
                  <div className="absolute bottom-0 left-0 w-7 h-7 border-b-2 border-l-2 border-[#06B6D4] rounded-bl-lg" />
                  <div className="absolute bottom-0 right-0 w-7 h-7 border-b-2 border-r-2 border-[#10B981] rounded-br-lg" />
                </div>

                <div />
              </div>
            )}

            {/* Pre-camera Privacy Gate & Upload Alternative */}
            {!cameraActive && (
              <div className="relative z-10 flex-1 flex flex-col items-center justify-center p-6 md:p-10 text-center">
                <OfficialLogoCard className="w-16 h-16 mb-4" />
                <h2 className="text-xl font-semibold">
                  {cameraConsentAccepted ? 'Camera Standby' : 'Camera & Privacy Notice'}
                </h2>
                <p className="mt-2 text-sm text-slate-300 max-w-md leading-relaxed">
                  {privacyMode === 'local-only'
                    ? 'Private On-Device Mode: room photos are analyzed locally on your device and are never uploaded.'
                    : 'Smart Hybrid Mode: analyzes objects and layout on your device with optional cloud insights for personalized suggestions.'}
                </p>

                {cameraError && (
                  <div className="mt-4 max-w-md rounded-xl bg-amber-500/15 border border-amber-400/30 p-3 text-xs text-amber-200 flex items-start gap-2 text-left">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{cameraError}</span>
                  </div>
                )}

                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => startCamera()}
                    disabled={!selectedRoomId}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl roomsense-gradient-bg text-white text-sm font-semibold shadow-md shadow-[#2563EB]/25 transition-all cursor-pointer disabled:opacity-50"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Enable Live Camera</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={!selectedRoomId}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <ImagePlus className="w-4 h-4" />
                    <span>Upload Photo</span>
                  </button>
                </div>
              </div>
            )}

            {/* Live Camera Controls Footer */}
            {cameraActive && (
              <div className="relative z-10 bg-[#080E20]/88 backdrop-blur-md border-t border-white/10 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleFacingMode}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium cursor-pointer min-h-[44px]"
                  >
                    <FlipHorizontal2 className="w-4 h-4" />
                    <span>Flip</span>
                  </button>

                  {torchSupported && (
                    <button
                      type="button"
                      onClick={toggleTorch}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium cursor-pointer min-h-[44px] ${
                        torchOn ? 'bg-[#F5B942] text-[#080E20]' : 'bg-white/10 hover:bg-white/15'
                      }`}
                    >
                      <Flashlight className="w-4 h-4" />
                      <span>Flash</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setPeriodicCaptureOn((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium cursor-pointer min-h-[44px] ${
                      periodicCaptureOn ? 'roomsense-gradient-bg text-white' : 'bg-white/10 hover:bg-white/15'
                    }`}
                  >
                    <Timer className="w-4 h-4" />
                    <span>{periodicCaptureOn ? 'Cancel' : '12s Timer'}</span>
                  </button>
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium cursor-pointer min-h-[44px]"
                  >
                    <ImagePlus className="w-4 h-4" />
                    <span>Upload</span>
                  </button>
                  <button
                    type="button"
                    onClick={captureVideoFrame}
                    className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#06B6D4] hover:bg-[#0891B2] text-[#080E20] text-sm font-semibold cursor-pointer min-h-[44px]"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Capture</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Captured / Uploaded Review & Confirmation Screen */
          <div className="flex flex-col">
            <div className="relative bg-[#070B14] flex items-center justify-center max-h-[480px] overflow-hidden">
              <img
                src={capturedRawUrl}
                alt="Captured room preview for AI analysis"
                className="max-h-[480px] w-auto object-contain"
              />
              {analyzing && (
                <div className="absolute inset-0 bg-[#080E20]/82 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center">
                  <Loader2 className="w-9 h-9 text-[#06B6D4] animate-spin mb-3" />
                  <p className="text-base font-semibold">
                    {scanStage === 'edge_detection'
                      ? 'Scanning Objects & Room Layout...'
                      : scanStage === 'cv_analyzers'
                        ? 'Evaluating Surfaces & Bed Condition...'
                        : scanStage === 'memory_scoring'
                          ? 'Matching Against Room Memory...'
                          : scanStage === 'cloud_reasoning'
                            ? 'Generating Personalized Suggestions...'
                            : 'Preparing Room Photo...'}
                  </p>
                  <p className="text-xs text-slate-300 mt-1 max-w-sm">
                    {privacyMode === 'local-only'
                      ? 'Analyzing privately on your device.'
                      : 'Checking layout, cleanliness, and tailored recommendations.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    className="mt-4 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium cursor-pointer"
                  >
                    Cancel Analysis
                  </button>
                </div>
              )}
            </div>

            <div className="p-4 sm:p-5 bg-white dark:bg-[#0F1624] text-[#080E20] dark:text-white border-t border-slate-200 dark:border-[#1E293B] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <label className="flex items-start gap-2.5 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={savePhotoToHistory}
                    onChange={(e) => setSavePhotoToHistory(e.target.checked)}
                    className="mt-1 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
                  />
                  <span>
                    <span className="font-medium block">Save compressed photo in private scan history</span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Enables side-by-side Before &amp; After visual comparisons. Uncheck to keep scores only.
                    </span>
                  </span>
                </label>

                <div className="flex items-center justify-end gap-2.5 shrink-0 w-full sm:w-auto">
                  <button
                    type="button"
                    disabled={analyzing}
                    onClick={() => {
                      setCapturedRawUrl(null);
                      setAnalysisError(null);
                      if (sourceType === 'camera') {
                        startCamera();
                      }
                    }}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E293B] text-sm font-medium hover:bg-slate-50 dark:hover:bg-[#161F33] cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Retake</span>
                  </button>

                  <button
                    type="button"
                    disabled={analyzing || !selectedRoomId}
                    onClick={runAnalysis}
                    className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl roomsense-gradient-bg text-white text-sm font-semibold shadow-sm shadow-[#2563EB]/20 cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>{analyzing ? 'Analyzing...' : 'Analyze Room'}</span>
                  </button>
                </div>
              </div>

              {analysisError && (
                <div className="rounded-xl bg-red-500/10 border border-red-500/25 p-3.5 text-xs text-red-600 dark:text-red-400 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{analysisError}</span>
                </div>
              )}

              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <Shield className="w-3.5 h-3.5 text-[#06B6D4] shrink-0" />
                <span>
                  {privacyMode === 'local-only'
                    ? 'Private On-Device Mode: photos stay strictly on your device.'
                    : 'Your photo is used only for this scan unless you choose to save it above.'}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileUpload}
        className="hidden"
      />
    </div>
  );
};
