import { useTranslation } from '@/lib/i18n/i18n-context';
import React, { useEffect, useRef, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Camera, ScanLine, AlertCircle, RefreshCw } from 'lucide-react';

interface BarcodeScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDetected: (barcode: string) => void;
}

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({
  isOpen,
  onClose,
  onDetected,
}) => {
  const { t: uiText } = useTranslation();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');
  const streamRef = useRef<MediaStream | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  const playBeep = () => {
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.type = 'sine';
      osc.frequency.value = 1800;
      gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.15);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.15);
      if (navigator.vibrate) navigator.vibrate(80);
    } catch (e) {
      // AudioContext may be blocked before interaction
    }
  };

  const startCamera = async () => {
    setCameraError(null);
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Camera access not supported on this device/browser');
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.setAttribute('playsinline', 'true');
        await videoRef.current.play();
        setCameraActive(true);
        startScanningLoop();
      }
    } catch (err: any) {
      console.warn('Camera failed:', err);
      setCameraError(err.message || 'Could not open camera. Please allow camera permissions.');
    }
  };

  const stopCamera = () => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const startScanningLoop = () => {
    // Check if browser native BarcodeDetector is supported
    if ('BarcodeDetector' in window) {
      try {
        const barcodeDetector = new (window as any).BarcodeDetector({
          formats: ['ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e', 'qr_code'],
        });

        const detectFrame = async () => {
          if (!videoRef.current || videoRef.current.readyState < 2) {
            animationFrameRef.current = requestAnimationFrame(detectFrame);
            return;
          }

          try {
            const barcodes = await barcodeDetector.detect(videoRef.current);
            if (barcodes.length > 0) {
              const rawValue = barcodes[0].rawValue;
              if (rawValue) {
                playBeep();
                stopCamera();
                onDetected(rawValue);
                onClose();
                return;
              }
            }
          } catch (e) {
            // ignore frame scan failure
          }

          animationFrameRef.current = requestAnimationFrame(detectFrame);
        };

        animationFrameRef.current = requestAnimationFrame(detectFrame);
      } catch (err) {
        console.warn('BarcodeDetector initialization note:', err);
      }
    } else {
      setCameraError('Live camera scanning requires Chrome/Edge/Android. Use the manual entry or physical barcode scanner below.');
    }
  };

  useEffect(() => {
    if (isOpen) {
      startCamera();
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [isOpen]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (manualCode.trim()) {
      playBeep();
      stopCamera();
      onDetected(manualCode.trim());
      onClose();
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={uiText('ui.scan_product_barcode')} size="sm">
      <div className="space-y-4">
        {/* Viewfinder Camera Box */}
        <div className="relative aspect-video sm:aspect-4/3 bg-black rounded-xl overflow-hidden flex items-center justify-center border border-neutral-800">
          <video
            ref={videoRef}
            className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
          />

          {cameraActive && (
            <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center">
              <div className="w-56 h-36 border-2 border-emerald-500 rounded-lg relative flex items-center justify-center shadow-lg">
                <div className="w-full h-0.5 bg-emerald-400 animate-pulse" />
                <span className="absolute -bottom-6 text-[10px] text-white/90 font-medium bg-black/60 px-2 py-0.5 rounded-full">
                  {uiText('ui.align_barcode_in_box')}
                </span>
              </div>
            </div>
          )}

          {!cameraActive && (
            <div className="p-4 text-center space-y-2">
              <Camera className="w-8 h-8 mx-auto text-neutral-500" />
              {cameraError ? (
                <div className="text-xs text-rose-400 max-w-xs mx-auto">
                  <p className="font-semibold">{uiText('ui.camera_unavailable')}</p>
                  <p className="text-[11px] mt-0.5">{cameraError}</p>
                </div>
              ) : (
                <p className="text-xs text-neutral-400">{uiText('ui.starting_camera_viewfinder')}</p>
              )}
            </div>
          )}
        </div>

        {/* Manual or Physical Barcode Input */}
        <form onSubmit={handleManualSubmit} className="space-y-2 pt-1">
          <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
            {uiText('ui.manual_barcode_physical_scanner_input')}
          </label>
          <div className="flex gap-2">
            <Input
              type="text"
              placeholder="e.g. 890123456701"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              className="font-medium text-sm"
              autoFocus={!cameraActive}
            />
            <Button type="submit" size="sm" className="bg-brand-700 hover:bg-brand-800 text-white shrink-0">
              {uiText('ui.lookup')}
            </Button>
          </div>
        </form>

        <div className="flex justify-between items-center pt-2 border-t border-border">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={startCamera}
            className="text-xs gap-1"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{uiText('ui.restart_camera')}</span>
          </Button>

          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            {uiText('btn.cancel')}
          </Button>
        </div>
      </div>
    </Modal>
  );
};

