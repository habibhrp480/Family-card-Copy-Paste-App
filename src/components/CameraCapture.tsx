import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, X } from 'lucide-react';
import { AppError, DocumentSide } from '../types/document';

interface CameraCaptureProps {
  isOpen: boolean;
  activeSide: DocumentSide;
  onCapture: (file: File, side: DocumentSide) => void;
  onClose: () => void;
  onError: (err: AppError) => void;
}

export function CameraCapture({
  isOpen,
  activeSide,
  onCapture,
  onClose,
  onError,
}: CameraCaptureProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [isReady, setIsReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setIsReady(false);
  }, []);

  const startCamera = useCallback(async () => {
    stopStream();
    setCameraError(null);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      const msg = 'এই ব্রাউজারে সরাসরি ক্যামেরা ব্যবহারের সুবিধা পাওয়া যায়নি।';
      setCameraError(msg);
      onError({
        code: 'CAMERA_UNAVAILABLE',
        titleBn: 'ক্যামেরা পাওয়া যায়নি',
        messageBn: msg,
        recoveryBn: 'ছবি নির্বাচন করুন বোতামের মাধ্যমে গ্যালারি থেকে ছবি আপলোড করুন।',
      });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setIsReady(true);
      }
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      const isDenied = name === 'NotAllowedError' || name === 'PermissionDeniedError';
      const errObj: AppError = isDenied
        ? {
            code: 'CAMERA_PERMISSION_DENIED',
            titleBn: 'ক্যামেরার অনুমতি পাওয়া যায়নি',
            messageBn: 'ক্যামেরা ব্যবহার করার অনুমতি বাতিল বা ব্লক করা হয়েছে।',
            recoveryBn: 'ব্রাউজারের অ্যাড্রেস বার থেকে ক্যামেরার অনুমতি দিন অথবা ফাইল আপলোড ব্যবহার করুন।',
          }
        : {
            code: 'CAMERA_UNAVAILABLE',
            titleBn: 'ক্যামেরা চালু করা যায়নি',
            messageBn: 'ডিভাইসে কোনো সক্রিয় ক্যামেরা পাওয়া যায়নি বা অন্য অ্যাপ ক্যামেরা ব্যবহার করছে।',
            recoveryBn: 'অন্য অ্যাপ বন্ধ করে আবার চেষ্টা করুন অথবা গ্যালারি থেকে ছবি আপলোড করুন।',
          };

      setCameraError(errObj.messageBn);
      onError(errObj);
    }
  }, [facingMode, onError, stopStream]);

  useEffect(() => {
    if (isOpen) {
      void startCamera();
    } else {
      stopStream();
    }
    return () => {
      stopStream();
    };
  }, [isOpen, startCamera, stopStream]);

  const handleCapturePhoto = () => {
    const video = videoRef.current;
    if (!video || !isReady || video.videoWidth === 0 || video.videoHeight === 0) {
      setCameraError('ক্যামেরার ফ্রেম এখনো প্রস্তুত নয়। অনুগ্রহ করে একটু অপেক্ষা করে আবার চেষ্টা করুন।');
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setCameraError('ছবি সংরক্ষণ করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
          return;
        }
        const file = new File([blob], `captured-${activeSide}-${Date.now()}.png`, {
          type: 'image/png',
        });
        stopStream();
        onCapture(file, activeSide);
        onClose();
      },
      'image/png',
      0.95
    );
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ক্যামেরা দিয়ে ডকুমেন্টের ছবি তুলুন"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
    >
      <div className="w-full max-w-2xl bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 bg-slate-50">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">ক্যামেরা ক্যাপচার</h3>
            <p className="text-xs text-slate-600">
              ডকুমেন্টটি ফ্রেমের ভেতরে সোজা করে ধরুন এবং পর্যাপ্ত আলো নিশ্চিত করুন
            </p>
          </div>
          <button
            type="button"
            aria-label="ক্যামেরা বন্ধ করুন"
            onClick={() => {
              stopStream();
              onClose();
            }}
            className="p-2 rounded-lg text-slate-600 hover:bg-slate-200 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="relative bg-slate-900 aspect-video flex items-center justify-center overflow-hidden">
          {cameraError ? (
            <div className="p-6 text-center max-w-md space-y-2">
              <p className="text-sm font-semibold text-rose-300">{cameraError}</p>
              <p className="text-xs text-slate-300">
                অনুগ্রহ করে ব্রাউজারের ক্যামেরা অনুমতি পরীক্ষা করুন অথবা ডিভাইস থেকে ছবি আপলোড করুন।
              </p>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full h-full object-contain"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-6 border-2 border-dashed border-white/70 rounded-lg"
              />
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-slate-200 bg-white">
          <button
            type="button"
            onClick={() => setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            ক্যামেরা পরিবর্তন
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                stopStream();
                onClose();
              }}
              className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              বাতিল
            </button>
            <button
              type="button"
              disabled={!isReady || Boolean(cameraError)}
              onClick={handleCapturePhoto}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 disabled:text-slate-500 text-white text-sm font-medium transition-colors cursor-pointer"
            >
              <Camera className="w-4 h-4" aria-hidden="true" />
              ছবি তুলুন
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
