import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { AlertCircle, Camera, CheckCircle2, RefreshCw, Volume2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { Santri } from '../../lib/types';
import { Modal } from '../shared/UiPrimitives';

interface Props {
  open: boolean;
  onClose: () => void;
  onScanCode: (code: string) => Santri | null;
  kelasId: string;
}

interface ScanBanner {
  type: 'success' | 'error';
  title: string;
  subtitle?: string;
}

const SCAN_READER_ELEMENT_ID = 'tpq-qr-reader-viewport';
const DUPLICATE_COOLDOWN_MS = 2000;
const BANNER_DURATION_MS = 2000;

function playBeep(kind: 'success' | 'error' = 'success'): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (kind === 'success') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1046.5, ctx.currentTime); // C6 crisp chime
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.22, ctx.currentTime + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.16);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.18);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(280, ctx.currentTime);
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.16, ctx.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.22);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.24);
    }

    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 350);
  } catch {
    // Ignore audio errors if browser blocks autoplay
  }
}

export const QrScannerModal: React.FC<Props> = ({ open, onClose, onScanCode }) => {
  const { db } = useApp();
  const [cameraState, setCameraState] = useState<'starting' | 'active' | 'error'>('starting');
  const [cameraError, setCameraError] = useState('');
  const [manualCode, setManualCode] = useState('');
  const [banner, setBanner] = useState<ScanBanner | null>(null);
  const [recentScans, setRecentScans] = useState<Array<{ id: string; nama: string; nis: string; time: string }>>([]);
  const [retryToken, setRetryToken] = useState(0);

  const onScanCodeRef = useRef(onScanCode);
  onScanCodeRef.current = onScanCode;

  const dbRef = useRef(db);
  dbRef.current = db;

  const cooldownMapRef = useRef<Map<string, number>>(new Map());
  const bannerTimerRef = useRef<number | null>(null);

  const showBanner = useCallback((next: ScanBanner) => {
    setBanner(next);
    if (bannerTimerRef.current !== null) {
      window.clearTimeout(bannerTimerRef.current);
    }
    bannerTimerRef.current = window.setTimeout(() => {
      setBanner(null);
      bannerTimerRef.current = null;
    }, BANNER_DURATION_MS);
  }, []);

  const processDecodedText = useCallback(
    (rawText: string, source: 'camera' | 'manual') => {
      const normalized = rawText.trim().toLowerCase();
      if (!normalized) return;

      const currentDb = dbRef.current;
      const found = currentDb?.santri.find(
        (s) =>
          s.nis.trim().toLowerCase() === normalized ||
          s.id.trim().toLowerCase() === normalized
      );

      // Cooldown check (only for continuous camera scanning so manual resubmit still works)
      const now = Date.now();
      const cooldownKey = found ? found.id : normalized;
      const lastTs = cooldownMapRef.current.get(cooldownKey) || 0;
      if (source === 'camera' && now - lastTs < DUPLICATE_COOLDOWN_MS) {
        return;
      }
      cooldownMapRef.current.set(cooldownKey, now);

      if (!found) {
        playBeep('error');
        showBanner({
          type: 'error',
          title: 'Kartu Tidak Dikenali',
          subtitle: `Kode "${rawText.trim()}" tidak cocok dengan NIS atau ID santri mana pun.`,
        });
        return;
      }

      // Trigger attendance update in parent
      onScanCodeRef.current(rawText.trim());
      playBeep('success');

      const kelasNama = currentDb?.kelas.find((k) => k.id === found.kelasId)?.nama || '';
      showBanner({
        type: 'success',
        title: `✅ ${found.nama} - Tercatat Hadir`,
        subtitle: `${found.nis}${kelasNama ? ` · ${kelasNama}` : ''}`,
      });

      const scanTime = new Date().toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      setRecentScans((prev) => [
        { id: `${found.id}_${now}`, nama: found.nama, nis: found.nis, time: scanTime },
        ...prev.filter((item) => item.nis !== found.nis).slice(0, 4),
      ]);
    },
    [showBanner]
  );

  // Initialize and tear down html5-qrcode camera stream cleanly
  useEffect(() => {
    if (!open) {
      setBanner(null);
      setCameraError('');
      setCameraState('starting');
      cooldownMapRef.current.clear();
      return;
    }

    let cancelled = false;
    let html5Qr: Html5Qrcode | null = null;
    let isStarted = false;

    const startScanner = async () => {
      setCameraState('starting');
      setCameraError('');

      // Wait briefly for Modal portal DOM node to mount
      await new Promise((r) => window.setTimeout(r, 80));
      if (cancelled) return;

      const el = document.getElementById(SCAN_READER_ELEMENT_ID);
      if (!el) {
        setCameraState('error');
        setCameraError('Area kamera belum siap. Tekan tombol coba lagi.');
        return;
      }

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraState('error');
        setCameraError('Browser ini tidak mendukung akses kamera langsung. Gunakan input manual NIS di bawah.');
        return;
      }

      try {
        html5Qr = new Html5Qrcode(SCAN_READER_ELEMENT_ID, { verbose: false });
        const scanConfig = {
          fps: 10,
          qrbox: { width: 250, height: 250 },
          aspectRatio: 1.0,
        };

        const handleSuccess = (decodedText: string) => {
          if (cancelled) return;
          processDecodedText(decodedText, 'camera');
        };

        const handleScanFailure = () => {
          // Ignore per-frame decode misses for smooth continuous scanning
        };

        // 1. Prefer strict rear camera on mobile phones
        try {
          await html5Qr.start(
            { facingMode: { exact: 'environment' } },
            scanConfig,
            handleSuccess,
            handleScanFailure
          );
          isStarted = true;
        } catch {
          if (cancelled) return;
          // 2. Fallback to ideal environment camera (works on laptop webcams & tablets)
          try {
            await html5Qr.start(
              { facingMode: 'environment' },
              scanConfig,
              handleSuccess,
              handleScanFailure
            );
            isStarted = true;
          } catch {
            if (cancelled) return;
            // 3. Final fallback to first available video device ID
            const cameras = await Html5Qrcode.getCameras();
            if (!cameras || cameras.length === 0) {
              throw new Error('Tidak ada kamera terdeteksi');
            }
            const preferredCam =
              cameras.find((c) => /back|rear|belakang|environment/i.test(c.label)) ||
              cameras[cameras.length - 1];
            await html5Qr.start(
              preferredCam.id,
              scanConfig,
              handleSuccess,
              handleScanFailure
            );
            isStarted = true;
          }
        }

        if (cancelled) {
          if (isStarted) {
            await html5Qr.stop().catch(() => {});
          }
          try {
            html5Qr.clear();
          } catch {
            // ignore
          }
          return;
        }

        setCameraState('active');
      } catch (err) {
        if (cancelled) return;
        const msg =
          err instanceof Error && /permission|notallowed/i.test(err.message)
            ? 'Izin kamera ditolak. Aktifkan izin kamera di browser HP Anda atau gunakan input manual NIS di bawah.'
            : 'Kamera belakang tidak dapat diakses. Gunakan input manual NIS di bawah sebagai cadangan.';
        setCameraError(msg);
        setCameraState('error');
      }
    };

    void startScanner();

    return () => {
      cancelled = true;
      if (bannerTimerRef.current !== null) {
        window.clearTimeout(bannerTimerRef.current);
        bannerTimerRef.current = null;
      }
      if (html5Qr) {
        const instance = html5Qr;
        const cleanup = async () => {
          if (isStarted) {
            try {
              await instance.stop();
            } catch {
              // ignore already stopped errors
            }
          }
          try {
            instance.clear();
          } catch {
            // ignore clear errors
          }
        };
        void cleanup();
      }
    };
  }, [open, processDecodedText, retryToken]);

  if (!db) return null;

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = manualCode.trim();
    if (!clean) return;
    processDecodedText(clean, 'manual');
    setManualCode('');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Scan Kartu QR Santri"
      subtitle="Arahkan kamera belakang ke kode QR pada kartu santri"
      maxWidth="max-w-lg"
    >
      <div className="space-y-4">
        {/* Camera Viewport */}
        <div className="relative rounded-2xl overflow-hidden bg-[#0F1F1A] min-h-[280px] flex items-center justify-center">
          {/* Dedicated html5-qrcode container */}
          <div
            id={SCAN_READER_ELEMENT_ID}
            className="w-full [&_video]:!w-full [&_video]:!h-full [&_video]:!object-cover [&_img]:hidden"
          />

          {/* Loading overlay */}
          {cameraState === 'starting' && (
            <div className="absolute inset-0 bg-[#0F1F1A] flex flex-col items-center justify-center text-white/85 px-6 text-center z-10">
              <Camera className="w-9 h-9 mb-2.5 text-[#34D399] animate-pulse" />
              <p className="text-sm font-semibold">Mengaktifkan Kamera Belakang...</p>
              <p className="text-[11px] text-white/60 mt-1">
                Izinkan akses kamera jika browser meminta konfirmasi.
              </p>
            </div>
          )}

          {/* Error fallback overlay */}
          {cameraState === 'error' && (
            <div className="absolute inset-0 bg-[#0F1F1A] flex flex-col items-center justify-center text-white/85 px-6 text-center z-10 gap-3">
              <AlertCircle className="w-9 h-9 text-[#FBBF24]" />
              <div>
                <p className="text-sm font-semibold">Kamera Belum Tersedia</p>
                <p className="text-xs text-white/70 mt-1 leading-relaxed">{cameraError}</p>
              </div>
              <button
                type="button"
                onClick={() => setRetryToken((v) => v + 1)}
                className="px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Coba Buka Kamera Lagi
              </button>
            </div>
          )}

          {/* Big 2-second confirmation overlay banner */}
          {banner && (
            <div
              className={`absolute inset-x-3 top-3 z-20 rounded-2xl px-4 py-3.5 shadow-xl border-2 flex items-center gap-3 ${
                banner.type === 'success'
                  ? 'bg-[#16A34A] border-[#BBF7D0] text-white'
                  : 'bg-[#DC2626] border-[#FECACA] text-white'
              }`}
            >
              {banner.type === 'success' ? (
                <CheckCircle2 className="w-7 h-7 shrink-0" />
              ) : (
                <AlertCircle className="w-7 h-7 shrink-0" />
              )}
              <div className="min-w-0">
                <p className="text-sm sm:text-base font-bold leading-snug truncate">
                  {banner.title}
                </p>
                {banner.subtitle && (
                  <p className="text-[11px] text-white/90 font-mono truncate mt-0.5">
                    {banner.subtitle}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Status helper strip */}
        <div className="flex items-center justify-between gap-2 text-[11px] text-[#485C50] bg-[#FAF7EE] border border-[#E6DFCD] rounded-xl px-3.5 py-2">
          <span className="inline-flex items-center gap-1.5">
            <span
              className={`w-2 h-2 rounded-full ${
                cameraState === 'active' ? 'bg-[#16A34A]' : 'bg-[#D97706]'
              }`}
            />
            {cameraState === 'active'
              ? 'Kamera aktif — otomatis siap scan berikutnya (cooldown 2 dtk)'
              : 'Gunakan input manual NIS di bawah jika kamera terkendala'}
          </span>
          <Volume2 className="w-3.5 h-3.5 text-[#687B70] shrink-0" aria-hidden="true" />
        </div>

        {/* Fallback Manual NIS Input */}
        <form onSubmit={handleManualSubmit} className="space-y-1.5">
          <label htmlFor="qr-manual-nis" className="block text-[11px] font-medium text-[#485C50]">
            Input Manual NIS (Cadangan jika gelap / kamera bermasalah)
          </label>
          <div className="flex gap-2">
            <input
              id="qr-manual-nis"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Ketik NIS atau ID santri (mis: TPQ-2026-001)"
              className="flex-1 h-11 px-3.5 rounded-xl bg-[#F8F5EB] border border-[#DDD5BF] text-xs font-mono text-[#14251B] focus:outline-none focus:border-brand focus:bg-white"
            />
            <button
              type="submit"
              className="px-4 h-11 rounded-xl bg-brand hover:bg-brand-hover text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Catat Hadir
            </button>
          </div>
        </form>

        {/* Recent Scans Log in this session */}
        {recentScans.length > 0 && (
          <div className="pt-2 border-t border-[#F0EAD8] space-y-2">
            <p className="text-[11px] font-semibold text-[#485C50]">
              Terakhir Tercatat Hadir ({recentScans.length})
            </p>
            <div className="flex flex-wrap gap-1.5">
              {recentScans.map((item) => (
                <span
                  key={item.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[11px] text-[#065F46] font-medium"
                >
                  <CheckCircle2 className="w-3 h-3 shrink-0" />
                  {item.nama}
                  <span className="text-[#047857]/75 font-mono">{item.time}</span>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
