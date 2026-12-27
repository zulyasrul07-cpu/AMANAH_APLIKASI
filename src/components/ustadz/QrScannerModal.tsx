import React, { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, QrCode } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useApp } from '../../context/AppContext';
import { Modal } from '../shared/UiPrimitives';

interface Props {
  open: boolean;
  onClose: () => void;
  onScanCode: (nis: string) => void;
  kelasId: string;
}

export const QrScannerModal: React.FC<Props> = ({ open, onClose, onScanCode, kelasId }) => {
  const { db } = useApp();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [cameraState, setCameraState] = useState<'idle' | 'active' | 'fallback'>('idle');
  const [manualCode, setManualCode] = useState('');
  const [lastScanned, setLastScanned] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let stream: MediaStream | null = null;
    let active = true;

    const startCamera = async () => {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          setCameraState('fallback');
          return;
        }
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraState('active');
      } catch {
        if (active) setCameraState('fallback');
      }
    };

    void startCamera();

    return () => {
      active = false;
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [open]);

  if (!db) return null;

  const classSantri = db.santri.filter((s) => (kelasId === 'all' ? true : s.kelasId === kelasId));

  const submitCode = (code: string) => {
    const clean = code.trim();
    if (!clean) return;
    onScanCode(clean);
    setLastScanned(clean);
    setManualCode('');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Scan Kartu QR Santri"
      subtitle="Arahkan kamera ke kode QR kartu, ketuk simulasi, atau ketik NIS manual"
      maxWidth="max-w-lg"
    >
      <div className="space-y-4">
        {/* Camera Viewport */}
        <div className="relative rounded-2xl overflow-hidden bg-[#0F1F1A] aspect-[16/10] flex items-center justify-center">
          {cameraState === 'active' ? (
            <video
              ref={videoRef}
              playsInline
              muted
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="text-center text-white/80 px-6">
              <Camera className="w-8 h-8 mx-auto mb-2 text-white/50" />
              <p className="text-xs font-medium">
                Mode Simulasi Pemindai Aktif
              </p>
              <p className="text-[11px] text-white/60 mt-1">
                Kamera tidak terdeteksi atau izin belum diberikan. Gunakan input NIS atau ketuk kartu QR di bawah untuk mencatat hadir instan.
              </p>
            </div>
          )}

          {/* Scanning Frame Overlay */}
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
            <div className="w-48 h-48 relative border-2 border-white/40 rounded-xl overflow-hidden">
              <div className="w-full h-0.5 bg-[#34D399] shadow-[0_0_12px_#34D399] animate-scan-line" />
            </div>
          </div>
        </div>

        {lastScanned && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#166534]">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              Berhasil memindai <strong className="font-mono">{lastScanned}</strong> — dicatat Hadir.
            </span>
          </div>
        )}

        {/* Manual NIS input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitCode(manualCode);
          }}
          className="flex gap-2"
        >
          <input
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder="Ketik NIS / kode kartu (mis: TPQ-2026-001)"
            className="flex-1 h-11 px-3.5 rounded-xl border border-[#D4DDD8] text-xs font-mono focus:outline-none focus:border-brand"
          />
          <button
            type="submit"
            className="px-4 h-11 rounded-xl bg-brand hover:bg-brand-hover text-white text-xs font-semibold whitespace-nowrap shrink-0"
          >
            Catat Hadir
          </button>
        </form>

        {/* Instant Simulated QR Card Buttons */}
        <div className="pt-2 border-t border-[#EEF2F0]">
          <p className="text-xs font-medium text-[#4B5B55] mb-2.5 flex items-center gap-1.5">
            <QrCode className="w-3.5 h-3.5" />
            Simulasi Scan Cepat (Ketuk Kartu Santri)
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto">
            {classSantri.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => submitCode(s.nis)}
                className="flex items-center gap-3 p-2.5 rounded-xl border border-[#E1E7E4] hover:border-brand hover:bg-brand-soft/50 text-left"
              >
                <div className="p-1 bg-white border border-[#E1E7E4] rounded shrink-0">
                  <QRCodeSVG value={s.nis} size={36} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#14201C] truncate">{s.nama}</p>
                  <p className="text-[11px] font-mono text-[#6C7D76]">{s.nis}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
};
