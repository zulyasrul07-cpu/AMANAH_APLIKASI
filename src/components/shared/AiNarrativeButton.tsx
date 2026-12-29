import React, { useState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import { generateAiNarrative, type AiNarrativeKind } from '../../lib/aiNarrative';

interface AiNarrativeButtonProps {
  kind: AiNarrativeKind;
  context: Record<string, string | number | boolean | undefined | null>;
  hint?: string;
  label?: string;
  disabled?: boolean;
  onGenerated: (text: string) => void;
  onError?: (message: string) => void;
  onSuccess?: () => void;
  className?: string;
}

export const AiNarrativeButton: React.FC<AiNarrativeButtonProps> = ({
  kind,
  context,
  hint,
  label = 'Buat Otomatis AI',
  disabled = false,
  onGenerated,
  onError,
  onSuccess,
  className = '',
}) => {
  const [loading, setLoading] = useState(false);

  const handleClick = async () => {
    if (loading || disabled) return;
    setLoading(true);
    try {
      const { text } = await generateAiNarrative({ kind, context, hint });
      onGenerated(text);
      onSuccess?.();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal membuat deskripsi otomatis.';
      onError?.(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={loading || disabled}
      title="Susun narasi otomatis dengan AI berdasarkan data yang sudah diisi"
      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#D4A72C]/55 bg-[#FDF8E7] hover:bg-[#F8ECC4] text-[#7A540B] text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${className}`}
    >
      {loading ? (
        <Loader2 className="w-3 h-3 animate-spin" />
      ) : (
        <Sparkles className="w-3 h-3 text-[#B47A12]" />
      )}
      <span>{loading ? 'Menyusun...' : label}</span>
    </button>
  );
};
