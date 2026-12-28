import type { AbsensiUstadz } from './types';

export const PHOTO_RETENTION_DAYS = 90;
export const PHOTO_RETENTION_MS = PHOTO_RETENTION_DAYS * 24 * 60 * 60 * 1000;
const MAX_SELFIE_DATA_URL_LENGTH = 260_000; // ~195 KB binary max

export function isValidSelfieDataUrl(url: string | undefined): boolean {
  if (!url || typeof url !== 'string') return false;
  if (url.length > MAX_SELFIE_DATA_URL_LENGTH) return false;
  return (
    url.startsWith('data:image/jpeg;base64,') ||
    url.startsWith('data:image/webp;base64,')
  );
}

export function buildFotoExpiryIso(baseMs = Date.now()): string {
  return new Date(baseMs + PHOTO_RETENTION_MS).toISOString();
}

export function getSelfieExpiryMs(record: AbsensiUstadz): number | null {
  if (record.fotoExpiredAt) {
    const parsed = Date.parse(record.fotoExpiredAt);
    if (Number.isFinite(parsed)) return parsed;
  }
  const refDate = record.diajukanPada || (record.tanggal ? `${record.tanggal}T00:00:00Z` : '');
  if (!refDate) return null;
  const parsed = Date.parse(refDate);
  if (!Number.isFinite(parsed)) return null;
  return parsed + PHOTO_RETENTION_MS;
}

export function isSelfieExpired(record: AbsensiUstadz, nowMs = Date.now()): boolean {
  if (!record.swafotoDataUrl) return false;
  const expiryMs = getSelfieExpiryMs(record);
  if (expiryMs === null) return false;
  return nowMs >= expiryMs;
}

export function getRemainingPhotoDays(record: AbsensiUstadz, nowMs = Date.now()): number | null {
  if (!record.swafotoDataUrl) return null;
  const expiryMs = getSelfieExpiryMs(record);
  if (expiryMs === null) return null;
  const diffMs = expiryMs - nowMs;
  if (diffMs <= 0) return 0;
  return Math.ceil(diffMs / (24 * 60 * 60 * 1000));
}

export function purgeExpiredAttendancePhotos(
  records: AbsensiUstadz[],
  nowMs = Date.now()
): { records: AbsensiUstadz[]; purgedCount: number } {
  let purgedCount = 0;
  const nowIso = new Date(nowMs).toISOString();

  const next = records.map((rec) => {
    if (!rec.swafotoDataUrl) return rec;
    if (!isSelfieExpired(rec, nowMs) && isValidSelfieDataUrl(rec.swafotoDataUrl)) {
      return rec;
    }
    purgedCount += 1;
    const { swafotoDataUrl: _removed, ...rest } = rec;
    void _removed;
    return {
      ...rest,
      fotoDihapusOtomatis: true,
      fotoDihapusPada: nowIso,
    };
  });

  return { records: next, purgedCount };
}

export function isAttendanceApproved(record: AbsensiUstadz): boolean {
  // Legacy records without statusVerifikasi remain approved for backward compatibility
  return (record.statusVerifikasi ?? 'disetujui') === 'disetujui';
}

export function buildGoogleMapsUrl(lat: number, lng: number): string {
  const safeLat = Number(lat);
  const safeLng = Number(lng);
  if (!Number.isFinite(safeLat) || !Number.isFinite(safeLng)) return '#';
  return `https://www.google.com/maps?q=${encodeURIComponent(`${safeLat.toFixed(6)},${safeLng.toFixed(6)}`)}`;
}
