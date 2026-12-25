"use client";

import jsQR from "jsqr";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, QrCode, X } from "lucide-react";

type BarcodeDetectorLike = {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
};

type BarcodeDetectorConstructor = new (options: {
  formats: string[];
}) => BarcodeDetectorLike;

export function QrScannerModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [statusMessage, setStatusMessage] = useState(
    "Starting camera to scan your table QR code...",
  );
  const [cameraSupported, setCameraSupported] = useState(true);

  useEffect(() => {
    if (!open) {
      return;
    }

    let cancelled = false;
    let stream: MediaStream | null = null;
    let timer: number | null = null;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }
    document.addEventListener("keydown", handleKeyDown);

    function handleDecodedValue(raw: string) {
      try {
        const parsed = new URL(raw, window.location.origin);
        if (parsed.origin === window.location.origin) {
          onClose();
          router.push(`${parsed.pathname}${parsed.search}${parsed.hash}`);
        } else {
          setStatusMessage(
            "This QR code does not belong to this restaurant.",
          );
        }
      } catch {
        setStatusMessage("Invalid QR code. Scan the printed code on your table.");
      }
    }

    async function startScanner() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraSupported(false);
        setStatusMessage(
          "Camera access is unavailable in this browser. Use your phone's Camera app to scan the QR code on your table.",
        );
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        if (videoRef.current) {
          videoRef.current.setAttribute("playsinline", "true");
          videoRef.current.setAttribute("webkit-playsinline", "true");
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }

        setCameraSupported(true);
        setStatusMessage("Point your camera at the table QR code.");

        const Detector = (
          window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }
        ).BarcodeDetector;
        const detector = Detector ? new Detector({ formats: ["qr_code"] }) : null;

        timer = window.setInterval(async () => {
          const video = videoRef.current;
          if (!video || video.readyState < 2) {
            return;
          }

          if (detector) {
            try {
              const results = await detector.detect(video);
              const raw = results.find((item) => Boolean(item.rawValue))?.rawValue;
              if (raw) {
                handleDecodedValue(raw);
                return;
              }
            } catch {
              // Fall through to canvas jsQR decoder below
            }
          }

          const canvas = canvasRef.current;
          if (!canvas || video.videoWidth === 0 || video.videoHeight === 0) {
            return;
          }
          const maxWidth = 640;
          const scale = Math.min(1, maxWidth / video.videoWidth);
          const width = Math.max(1, Math.floor(video.videoWidth * scale));
          const height = Math.max(1, Math.floor(video.videoHeight * scale));
          if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
          }
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (!ctx) {
            return;
          }
          ctx.drawImage(video, 0, 0, width, height);
          const imageData = ctx.getImageData(0, 0, width, height);
          const decoded = jsQR(imageData.data, width, height, {
            inversionAttempts: "dontInvert",
          });
          if (decoded?.data) {
            handleDecodedValue(decoded.data);
          }
        }, 300);
      } catch {
        setCameraSupported(false);
        setStatusMessage(
          "Camera permission was declined or unavailable. Use your phone's Camera app to scan the table QR code.",
        );
      }
    }

    void startScanner();

    return () => {
      cancelled = true;
      document.removeEventListener("keydown", handleKeyDown);
      if (timer !== null) {
        window.clearInterval(timer);
      }
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [open, onClose, router]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Scan table QR code"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-[#EAE6DF] bg-white shadow-2xl sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-[#EAE6DF] px-5 py-4">
          <div className="flex items-center gap-2">
            <QrCode aria-hidden="true" size={18} className="text-[#D97706]" />
            <h3 className="text-base font-semibold text-[#1C1917]">
              Scan Table QR
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR scanner"
            className="grid size-8 place-items-center rounded-full text-[#57534E] hover:bg-[#FAF9F6]"
          >
            <X aria-hidden="true" size={18} />
          </button>
        </div>

        <div className="space-y-4 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {cameraSupported ? (
            <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-[#1C1917]">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="size-full object-cover"
              />
              <canvas ref={canvasRef} className="hidden" aria-hidden="true" />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-10 rounded-2xl border-2 border-white/80 shadow-[0_0_0_9999px_rgba(28,25,23,0.35)]"
              />
            </div>
          ) : (
            <div className="grid place-items-center rounded-2xl border border-[#EAE6DF] bg-[#FAF9F6] px-5 py-10 text-center">
              <Camera
                aria-hidden="true"
                size={32}
                className="text-[#D97706]"
              />
              <p className="mt-3 text-sm font-medium text-[#1C1917]">
                Use your device camera
              </p>
            </div>
          )}

          <p className="text-center text-xs leading-5 text-[#57534E]">
            {statusMessage}
          </p>
        </div>
      </div>
    </div>
  );
}
