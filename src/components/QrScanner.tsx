'use client';

import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, CameraOff } from 'lucide-react';
import { Button, Spinner } from './ui';

/**
 * A live QR scanner that fills its box, like the phone app's scan screen: it starts the camera as soon as it is
 * on the page (the browser asks for permission itself the first time), shows the aiming frame, and reports the
 * first code it reads. It works with a phone's back camera or a laptop's webcam (laptops have cameras too, so
 * there is no phone-or-laptop guessing). Browsers only allow the camera on https or on localhost; elsewhere the
 * box says so and the caller falls back to typing the code.
 *
 * The frames never leave the device: they are decoded here with jsQR.
 *
 * - `onResult` is called once with the text of the first code read; the camera then stops. Remount (change `key`)
 *   to scan again.
 * - `busy` shows "Checking…" over the picture while the caller looks the code up.
 * - `onUnavailable` is called if the camera cannot start, so the caller can make the typed code the main option.
 * - `square` draws the phone app's scan screen instead: a square, square-cornered picture for a dark page,
 *   the corner marks drawn by the caller outside it.
 */
export function QrScannerView({
  onResult,
  busy,
  onUnavailable,
  square,
}: {
  onResult: (text: string) => void;
  busy?: boolean;
  onUnavailable?: (reason: string) => void;
  square?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const [mirror, setMirror] = useState(false);
  const [attempt, setAttempt] = useState(0); // bumping this restarts the camera ("Try again")

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    setError('');
    setReady(false);

    const stop = () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };

    const fail = (msg: string) => {
      setError(msg);
      onUnavailable?.(msg);
    };

    const tick = () => {
      if (stopped) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.readyState >= 2 && video.videoWidth) {
        // Decode a downscaled copy: plenty for a QR, and light on a phone's battery.
        const scale = Math.min(1, 720 / video.videoWidth);
        const w = Math.round(video.videoWidth * scale);
        const h = Math.round(video.videoHeight * scale);
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(video, 0, 0, w, h);
          const found = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' });
          if (found?.data) {
            stop();
            onResult(found.data);
            return;
          }
        }
      }
      timer = setTimeout(tick, 120); // about 8 looks a second
    };

    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        fail(
          window.isSecureContext
            ? 'This browser cannot use the camera.'
            : 'The camera only works on a secure (https) page.',
        );
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (stopped) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        // A laptop's webcam faces you, so its preview is mirrored like a mirror; a back camera is not.
        setMirror(stream.getVideoTracks()[0]?.getSettings?.().facingMode !== 'environment');
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
        setReady(true);
        tick();
      } catch (e) {
        const name = String((e as { name?: string })?.name || '');
        fail(
          name === 'NotAllowedError' || name === 'SecurityError'
            ? 'Camera access is blocked. Allow the camera for this site (the camera icon in the address bar), then try again.'
            : name === 'NotFoundError' || name === 'OverconstrainedError'
              ? 'No camera was found on this device.'
              : name === 'NotReadableError'
                ? 'The camera is being used by another app. Close it and try again.'
                : 'Could not start the camera.',
        );
      }
    })();

    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  if (error) {
    return (
      <div
        className={
          square
            ? 'flex aspect-square w-full flex-col items-center justify-center gap-3 bg-ink-900 px-6 text-center text-white'
            : 'flex aspect-[4/3] w-full flex-col items-center justify-center gap-3 rounded-[22px] bg-ink-25 px-6 text-center ring-1 ring-line-soft'
        }
      >
        <span className="flex size-14 items-center justify-center rounded-full bg-soft text-soft-text">
          <CameraOff className="size-7" />
        </span>
        <p className={square ? 'max-w-xs text-[12px] leading-[18px] text-white/60' : 'max-w-xs text-[14px] leading-relaxed text-ink-700'}>{error}</p>
        <Button variant="secondary" onClick={() => setAttempt((n) => n + 1)} icon={<Camera className="size-4" />}>
          Try the camera again
        </Button>
      </div>
    );
  }

  return (
    <div className={square ? 'relative aspect-square w-full overflow-hidden bg-ink-800' : 'relative aspect-[4/3] w-full overflow-hidden rounded-[22px] bg-ink-950 shadow-card'}>
      <video
        ref={videoRef}
        muted
        playsInline
        className="absolute inset-0 size-full object-cover"
        style={mirror ? { transform: 'scaleX(-1)' } : undefined}
      />
      <canvas ref={canvasRef} className="hidden" />
      {/* The aiming frame, with the picture dimmed around it. */}
      <div className={square ? 'hidden' : 'pointer-events-none absolute inset-0 flex items-center justify-center'}>
        <div className="relative size-[58%] max-w-[300px] rounded-2xl shadow-[0_0_0_999px_rgba(11,14,28,0.45)]">
          {[
            'left-0 top-0 border-l-4 border-t-4 rounded-tl-2xl',
            'right-0 top-0 border-r-4 border-t-4 rounded-tr-2xl',
            'left-0 bottom-0 border-b-4 border-l-4 rounded-bl-2xl',
            'right-0 bottom-0 border-b-4 border-r-4 rounded-br-2xl',
          ].map((c) => (
            <span key={c} className={`absolute size-8 border-white ${c}`} />
          ))}
        </div>
      </div>
      {(!ready || busy) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-ink-950/60 text-[14px] font-semibold text-white">
          <Spinner className="size-6" />
          {busy ? 'Checking the code…' : 'Starting the camera… allow it if your browser asks.'}
        </div>
      )}
    </div>
  );
}
