import React from 'react';

export const MosqueSilhouette: React.FC<{ className?: string; color?: string }> = ({
  className = '',
  color = 'currentColor',
}) => (
  <svg
    viewBox="0 0 420 120"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Left Minaret */}
    <path
      d="M52 120V56l4-10 4 10v64H52zm-2-50h12v4H50v-4z"
      fill={color}
      opacity="0.7"
    />
    {/* Small Left Dome */}
    <path d="M84 120V84c0-14 14-24 22-28 8 4 22 14 22 28v36H84z" fill={color} opacity="0.6" />
    {/* Center Grand Dome */}
    <path
      d="M150 120V68c0-24 28-40 42-46 14 6 42 22 42 46v52h-84z"
      fill={color}
      opacity="0.88"
    />
    <path d="M192 14v10M188 18a4 4 0 1 0 8 0" stroke={color} strokeWidth="2" opacity="0.9" />
    {/* Right Small Dome */}
    <path d="M254 120V82c0-13 13-22 21-26 8 4 21 13 21 26v38h-42z" fill={color} opacity="0.6" />
    {/* Right Minaret */}
    <path
      d="M326 120V48l5-12 5 12v72h-10zm-2-58h14v4h-14v-4z"
      fill={color}
      opacity="0.75"
    />
    {/* Far Right Dome */}
    <path d="M358 120V88c0-10 10-18 18-22 8 4 18 12 18 22v32h-36z" fill={color} opacity="0.45" />
    {/* Base ground */}
    <rect x="0" y="108" width="420" height="12" fill={color} opacity="0.9" />
  </svg>
);

export const HangingLanterns: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 110 86"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Left hanging lantern */}
    <line x1="28" y1="0" x2="28" y2="30" stroke="#E5C054" strokeWidth="1.5" opacity="0.85" />
    <path d="M20 38l8-8 8 8v16l-8 7-8-7V38z" fill="#E5C054" opacity="0.9" />
    <path d="M23 40h10v11l-5 4-5-4V40z" fill="#FFF8DC" opacity="0.85" />
    {/* Right higher lantern */}
    <line x1="72" y1="0" x2="72" y2="18" stroke="#E5C054" strokeWidth="1.5" opacity="0.8" />
    <path d="M66 24l6-6 6 6v12l-6 5-6-5V24z" fill="#E5C054" opacity="0.85" />
    <path d="M68 26h8v8l-4 3-4-3v-8z" fill="#FFF8DC" opacity="0.8" />
    {/* Tiny star dots */}
    <circle cx="48" cy="18" r="1.8" fill="#FBE59B" opacity="0.85" />
    <circle cx="94" cy="36" r="1.4" fill="#FBE59B" opacity="0.7" />
    <circle cx="12" cy="24" r="1.4" fill="#FBE59B" opacity="0.7" />
  </svg>
);

export const GoldCornerOrnament: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 120 120"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <g stroke="#D4A72C" strokeWidth="1" opacity="0.35">
      <circle cx="0" cy="0" r="96" strokeDasharray="4 4" />
      <circle cx="0" cy="0" r="74" />
      <circle cx="0" cy="0" r="52" strokeDasharray="3 3" />
      <path d="M0 0 L108 0 M0 0 L98 44 M0 0 L76 76 M0 0 L44 98 M0 0 L0 108" />
      <path d="M36 0 C36 20 20 36 0 36" />
      <path d="M64 0 C64 35 35 64 0 64" />
      <path d="M88 0 C88 49 49 88 0 88" />
    </g>
  </svg>
);

export const GoldWaveFooter: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 480 96"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    preserveAspectRatio="none"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M0 44 C110 86, 230 14, 340 46 C400 64, 445 50, 480 36 L480 96 L0 96 Z"
      fill="#1F7A3E"
      opacity="0.3"
    />
    <path
      d="M0 56 C130 96, 240 24, 360 58 C415 74, 455 62, 480 48 L480 62 C445 76, 405 86, 350 70 C235 38, 130 104, 0 68 Z"
      fill="#D4A72C"
      opacity="0.92"
    />
    <path
      d="M0 64 C135 102, 245 34, 362 66 C418 82, 455 70, 480 58 L480 96 L0 96 Z"
      fill="#0A5828"
    />
  </svg>
);

export const PersonAvatar: React.FC<{
  name?: string | null;
  gender?: 'L' | 'P';
  role?: 'admin' | 'ustadz' | 'wali' | 'santri';
  size?: 'sm' | 'md' | 'lg';
  photoUrl?: string;
}> = ({ name, gender = 'L', role = 'santri', size = 'md', photoUrl }) => {
  const safeName = typeof name === 'string' ? name : String(name ?? '');
  const initials = safeName
    .replace(/(Ustadz|Ustadzah|Bapak|Ibu|KH\.|H\.|Hj\.)/gi, '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] || '')
    .join('')
    .toUpperCase() || 'TP';

  const dims =
    size === 'sm'
      ? 'w-10 h-10 text-xs'
      : size === 'lg'
      ? 'w-16 h-16 text-lg'
      : 'w-12 h-12 text-sm';

  const palette =
    role === 'admin'
      ? 'bg-[#E7F4EC] text-[#0A5828] border-[#D4A72C]'
      : role === 'ustadz'
      ? gender === 'P'
        ? 'bg-[#FCEEF3] text-[#9D174D] border-[#E7C6D5]'
        : 'bg-[#E7F4EC] text-[#0A5828] border-[#B9DFC6]'
      : role === 'wali'
      ? 'bg-[#FDF4DC] text-[#92680B] border-[#EBD28C]'
      : gender === 'P'
      ? 'bg-[#EFEAFB] text-[#5B21B6] border-[#DDD2F7]'
      : 'bg-[#E6F0FC] text-[#1E40AF] border-[#C5DAF7]';

  if (photoUrl) {
    return (
      <img
        src={photoUrl}
        alt={safeName || 'Avatar'}
        className={`${dims} rounded-full border-2 object-cover shrink-0 select-none ${
          role === 'admin' ? 'border-[#D4A72C]' : 'border-[#E6DFCD]'
        }`}
      />
    );
  }

  return (
    <div
      className={`${dims} rounded-full border-2 font-bold flex items-center justify-center shrink-0 select-none ${palette}`}
      aria-hidden="true"
    >
      {initials}
    </div>
  );
};
