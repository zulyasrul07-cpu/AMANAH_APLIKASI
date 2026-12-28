import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ExternalLink,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { AbsensiLokasi } from '../../lib/types';
import { buildGoogleMapsUrl, PHOTO_RETENTION_DAYS } from '../../lib/attendancePrivacy';

interface Props {
  photo: string;
  location: AbsensiLokasi | null;
  onPhotoChange: (dataUrl: string) => void;
  onLocationChange: (loc: AbsensiLokasi | null) => void;
  teacherName?: string;
}

const MAX_CANVAS_WIDTH = 480;
const JPEG_QUALITY = 0.68;

function stampAndCompressImage(
  source: HTMLVideoElement | HTMLImageElement,
  sourceWidth: number,
  sourceHeight: number,
  location: AbsensiLokasi | null,
  teacherName?: string
): string {
  const scale = sourceWidth > MAX_CANVAS_WIDTH ? MAX_CANVAS_WIDTH / sourceWidth : 1;
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Mirror horizontally for natural selfie view when captured from live front camera
  if (source instanceof HTMLVideoElement) {
    ctx.save();
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(source, 0, 0, width, height);
    ctx.restore();
  } else {
    ctx.drawImage(source, 0, 0, width, height);
  }

  // Subtle bottom watermark bar with time + GPS info for authentic verification
  const barHeight = Math.max(42, Math.round(height * 0.13));
  ctx.fillStyle = 'rgba(10, 46, 25, 0.72)';
  ctx.fillRect(0, height - barHeight, width, barHeight);

  const timeStr = new Date().toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `bold ${Math.max(11, Math.round(width * 0.028))}px sans-serif`;
  ctx.fillText(teacherName ? `${teacherName} • ${timeStr}` : timeStr, 10, height - barHeight + Math.round(barHeight * 0.42));

  ctx.fillStyle = '#FDE68A';
  ctx.font = `${Math.max(10, Math.round(width * 0.024))}px monospace`;
  const locText = location
    ? `GPS: ${location.lat.toFixed(5)}, ${location.lng.toFixed(5)}${location.accuracy ? ` (±${Math.round(location.accuracy)}m)` : ''}`
    : 'GPS: Belum tersedia';
  ctx.fillText(locText, 10, height - Math.round(barHeight * 0.18));

  return canvas.toDataURL('image/jpeg', JPEG_QUALITY);
}

export const SelfieCapturePanel: React.FC<Props> = ({
  photo,
  location,
  onPhotoChange,
  onLocationChange,
  teacherName,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [locLoading, setLocLoading] = useState(false);
  const [locError, setLocError] = useState('');

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOpen(false);
  }, []);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  const fetchLocation = useCallback(() => {
    setLocError('');
    if (!navigator.geolocation) {
      setLocError('Browser ini tidak mendukung pengambilan lokasi GPS.');
      return;
    }
    setLocLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onLocationChange({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          capturedAt: new Date().toISOString(),
        });
        setLocLoading(false);
      },
      (err) => {
        setLocLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setLocError('Izin lokasi GPS ditolak. Aktifkan izin lokasi di browser HP Anda.');
        } else if (err.code === err.TIMEOUT) {
          setLocError('Waktu pencarian GPS habis. Coba ulangi di tempat yang lebih terbuka.');
        } else {
          setLocError('Lokasi GPS belum dapat dibaca. Silakan tekan tombol coba lagi.');
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  }, [onLocationChange]);

  const openFrontCamera = async () => {
    setCameraError('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Kamera langsung tidak didukung browser ini. Gunakan tombol Ambil Foto HP.');
      return;
    }
    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
      // Automatically request GPS when opening selfie camera
      if (!location) {
        fetchLocation();
      }
    } catch {
      setCameraError('Izin kamera ditolak atau tidak tersedia. Gunakan tombol Ambil Foto HP di bawah.');
    }
  };

  const handleCaptureFromVideo = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const dataUrl = stampAndCompressImage(
      video,
      video.videoWidth,
      video.videoHeight,
      location,
      teacherName
    );
    if (dataUrl) {
      onPhotoChange(dataUrl);
      stopCamera();
    }
  };

  const handleFileCapture = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraError('');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const img = new Image();
      img.onload = () => {
        const compressed = stampAndCompressImage(
          img,
          img.naturalWidth || img.width,
          img.naturalHeight || img.height,
          location,
          teacherName
        );
        if (compressed) {
          onPhotoChange(compressed);
          stopCamera();
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
    if (!location) {
      fetchLocation();
    }
    e.target.value = '';
  };

  return (
    <div className="p-4 rounded-2xl bg-[#F4FAF6] border border-[#CBE6D4] space-y-3.5 text-xs">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-bold text-[#0A5828] flex items-center gap-1.5">
            <Camera className="w-4 h-4" />
            Verifikasi Swafoto &amp; Lokasi HP
          </p>
          <p className="text-[11px] text-[#485C50] mt-0.5 leading-relaxed">
            Absensi akan berstatus <strong>Menunggu Persetujuan Admin</strong> sebelum dihitung ke gaji bulanan.
          </p>
        </div>
      </div>

      {/* Camera / Captured Photo Preview */}
      {cameraOpen ? (
        <div className="space-y-2.5">
          <div className="relative rounded-2xl overflow-hidden bg-[#0F1F1A] aspect-[4/3] max-h-[260px] mx-auto flex items-center justify-center">
            <video
              ref={videoRef}
              playsInline
              muted
              className="w-full h-full object-cover -scale-x-100"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleCaptureFromVideo}
              className="flex-1 h-10 px-4 rounded-full bg-brand hover:bg-brand-hover text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              Ambil Swafoto
            </button>
            <button
              type="button"
              onClick={stopCamera}
              className="h-10 px-4 rounded-full border border-[#D4DDD8] bg-white text-[#485C50] font-medium cursor-pointer"
            >
              Batal
            </button>
          </div>
        </div>
      ) : photo ? (
        <div className="space-y-2">
          <div className="relative rounded-2xl overflow-hidden border border-[#CBE6D4] bg-white max-w-xs mx-auto">
            <img src={photo} alt="Swafoto kehadiran" className="w-full h-auto block" />
            <button
              type="button"
              onClick={() => onPhotoChange('')}
              aria-label="Hapus swafoto"
              className="absolute top-2 right-2 p-2 rounded-full bg-[#DC2626] text-white shadow-sm cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-center text-[11px] font-semibold text-[#15803D] inline-flex items-center justify-center gap-1 w-full">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Swafoto siap diajukan
          </p>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={openFrontCamera}
            className="flex-1 min-w-[140px] h-10 px-4 rounded-full bg-brand hover:bg-brand-hover text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            Buka Kamera Depan
          </button>
          <label className="flex-1 min-w-[140px] h-10 px-4 rounded-full bg-white border border-[#CBE6D4] hover:border-brand text-[#0A5828] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer">
            <Camera className="w-4 h-4" />
            Ambil Foto HP
            <input
              type="file"
              accept="image/*"
              capture="user"
              onChange={handleFileCapture}
              className="hidden"
            />
          </label>
        </div>
      )}

      {cameraError && (
        <p className="text-[11px] text-[#B45309] flex items-start gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          {cameraError}
        </p>
      )}

      {/* GPS Location Row */}
      <div className="p-3 rounded-xl bg-white border border-[#DCEADF] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-[#14251B] inline-flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-brand" />
            Lokasi GPS Saat Ini
          </span>
          <button
            type="button"
            onClick={fetchLocation}
            disabled={locLoading}
            className="px-3 py-1 rounded-full bg-[#E7F4EC] hover:bg-[#D5ECDD] text-[#0A5828] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3 h-3 ${locLoading ? 'animate-spin' : ''}`} />
            {locLoading ? 'Mencari...' : location ? 'Perbarui' : 'Ambil Lokasi'}
          </button>
        </div>

        {location ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#485C50]">
            <span className="font-mono">
              {location.lat.toFixed(6)}, {location.lng.toFixed(6)}
              {location.accuracy ? ` (±${Math.round(location.accuracy)}m)` : ''}
            </span>
            <a
              href={buildGoogleMapsUrl(location.lat, location.lng)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-brand font-semibold inline-flex items-center gap-1 hover:underline"
            >
              Cek Peta
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        ) : (
          <p className="text-[11px] text-[#687B70]">
            Tekan <strong>Ambil Lokasi</strong> untuk merekam titik koordinat HP Anda.
          </p>
        )}

        {locError && (
          <p className="text-[11px] text-[#DC2626] flex items-start gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            {locError}
          </p>
        )}
      </div>

      {/* 90-day privacy assurance notice */}
      <div className="flex items-start gap-2 text-[11px] text-[#065F46] bg-[#ECFDF5] border border-[#BBF7D0] rounded-xl px-3 py-2 leading-relaxed">
        <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
        <span>
          Foto Anda tersimpan aman hanya untuk verifikasi Admin dan{' '}
          <strong>otomatis terhapus permanen setelah {PHOTO_RETENTION_DAYS} hari</strong>.
        </span>
      </div>
    </div>
  );
};
