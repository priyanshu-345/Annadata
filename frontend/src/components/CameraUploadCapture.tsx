import React, { useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, StopCircle, Upload } from 'lucide-react';

interface CameraUploadCaptureProps {
  title?: string;
  captureLabel?: string;
  onCapture: (payload: { blob: Blob; dataUrl: string; source: string; width: number; height: number }) => void;
  defaultFacing?: 'environment' | 'user';
  heightClass?: string;
  previewUrl?: string | null;
  placeholder?: React.ReactNode;
}

export const CameraUploadCapture: React.FC<CameraUploadCaptureProps> = ({
  title,
  captureLabel = 'Click Photo & Analyze',
  onCapture,
  defaultFacing = 'environment',
  heightClass = 'h-[260px]',
  previewUrl,
  placeholder,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [facing, setFacing] = useState<'environment' | 'user'>(defaultFacing);
  const [error, setError] = useState<string | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const startCamera = async (mode: 'environment' | 'user' = facing) => {
    setError(null);
    stopCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: mode },
      });
      streamRef.current = stream;
      setFacing(mode);
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) videoRef.current.srcObject = stream;
      }, 30);
    } catch {
      setError('Camera permission denied or unavailable. Please upload a photo instead.');
    }
  };

  const flipCamera = () => {
    const next = facing === 'environment' ? 'user' : 'environment';
    startCamera(next);
  };

  const handleShutter = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    const w = video.videoWidth || 640;
    const h = video.videoHeight || 480;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    stopCamera();
    canvas.toBlob(
      (blob) => {
        if (blob) onCapture({ blob, dataUrl, source: `Live Camera (${facing === 'environment' ? 'Rear' : 'Front'})`, width: w, height: h });
      },
      'image/jpeg',
      0.9
    );
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onload = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const maxW = 960;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob(
          (blob) => {
            if (blob) onCapture({ blob, dataUrl: canvas.toDataURL('image/jpeg', 0.9), source: `Uploaded: ${file.name}`, width: w, height: h });
          },
          'image/jpeg',
          0.9
        );
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-2.5">
      {title && <div className="text-xs font-bold uppercase tracking-wider text-[#5B6B60]">{title}</div>}
      <canvas ref={canvasRef} className="hidden" />

      {error && (
        <div className="rounded-xl bg-[#FEF3C7] border border-[#FDE68A] px-3 py-2 text-[11px] text-[#92400E]">
          {error}
        </div>
      )}

      {cameraActive ? (
        <div className="relative rounded-xl overflow-hidden bg-black border border-[#C9C2B2]">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`w-full ${heightClass} object-cover ${facing === 'user' ? 'scale-x-[-1]' : ''}`}
          />
          <div className="absolute top-2.5 right-2.5 rounded-full bg-black/60 backdrop-blur px-2.5 py-1 text-[10px] font-bold text-white">
            {facing === 'environment' ? '📷 Back Camera' : '🤳 Front Camera'}
          </div>
          <div className="absolute bottom-3 inset-x-3 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={handleShutter}
              className="rounded-full bg-[#D97706] hover:bg-[#B45309] px-5 py-2.5 text-xs font-extrabold text-white shadow-lg cursor-pointer"
            >
              {captureLabel}
            </button>
            <button
              type="button"
              onClick={flipCamera}
              className="inline-flex items-center gap-1 rounded-full bg-white/90 hover:bg-white px-3.5 py-2.5 text-[11px] font-extrabold text-[#0A2F1F] shadow cursor-pointer"
              title="Switch Front / Back Camera"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {facing === 'environment' ? 'Front Cam' : 'Back Cam'}
            </button>
            <button
              type="button"
              onClick={stopCamera}
              className="rounded-full bg-[#B91C1C] p-2.5 text-white shadow-lg cursor-pointer"
              title="Close camera"
            >
              <StopCircle className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border-2 border-dashed border-[#C9C2B2] bg-[#FAF8F3] p-4 text-center">
          {previewUrl ? (
            <img src={previewUrl} alt="Captured" className={`mx-auto ${heightClass} w-full object-contain rounded-lg mb-3 border border-[#E3DDD0] bg-[#161B18]`} />
          ) : (
            placeholder || (
              <div className="mx-auto py-8 flex flex-col items-center justify-center text-[#5B6B60] mb-2">
                <Camera className="h-8 w-8 text-[#14532D] mb-1.5" />
                <span className="text-xs font-semibold">Open Front/Back live camera or upload a photo</span>
              </div>
            )
          )}
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => startCamera('environment')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#D97706] hover:bg-[#B45309] px-3.5 py-2 text-xs font-bold text-white shadow cursor-pointer"
            >
              <Camera className="h-4 w-4" /> Back Camera
            </button>
            <button
              type="button"
              onClick={() => startCamera('user')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] px-3.5 py-2 text-xs font-bold text-white shadow cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Front Camera
            </button>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#14532D] hover:bg-[#1E6B3E] px-3.5 py-2 text-xs font-bold text-white shadow">
              <Upload className="h-4 w-4" /> Upload Photo
              <input type="file" accept="image/*" className="hidden" onChange={handleFile} />
            </label>
          </div>
        </div>
      )}
    </div>
  );
};
