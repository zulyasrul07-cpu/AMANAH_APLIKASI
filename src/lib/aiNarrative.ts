export type AiNarrativeKind =
  | 'pengumuman'
  | 'raport_catatan'
  | 'setoran_catatan'
  | 'absensi_materi'
  | 'mapel_keterangan'
  | 'kalender_keterangan'
  | 'komponen_keterangan'
  | 'payroll_catatan'
  | 'kas_keterangan'
  | 'settings_tagline'
  | 'laporan_ringkasan';

export interface GenerateNarrativeParams {
  prompt?: string;
  kind?: AiNarrativeKind;
  context?: Record<string, string | number | boolean | undefined | null>;
  hint?: string;
}

export interface GenerateNarrativeResult {
  text: string;
}

function composeNarrativePrompt(params: GenerateNarrativeParams): string {
  if (params.prompt && params.prompt.trim()) {
    return params.prompt.trim();
  }
  const lines: string[] = [];
  if (params.kind) {
    lines.push(`Susun narasi ${params.kind.replace(/_/g, ' ')} dalam bahasa Indonesia yang santun, ringkas, dan siap pakai tanpa tanda markdown.`);
  }
  if (params.context) {
    for (const [k, v] of Object.entries(params.context)) {
      if (v === null || v === undefined) continue;
      const clean = String(v).replace(/\s+/g, ' ').trim();
      if (clean) lines.push(`- ${k}: ${clean}`);
    }
  }
  if (params.hint?.trim()) {
    lines.push(`Arahan tambahan: ${params.hint.trim()}`);
  }
  return lines.join('\n');
}

export async function generateAiNarrative(
  params: GenerateNarrativeParams
): Promise<GenerateNarrativeResult> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 45000);
  const prompt = composeNarrativePrompt(params);

  try {
    const res = await fetch('/api/ai-narrative', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt,
        kind: params.kind,
        context: params.context,
        hint: params.hint?.trim() || undefined,
      }),
      signal: controller.signal,
    });

    const raw = await res.text();
    let data: { text?: string; message?: string; status?: string } = {};
    try {
      data = JSON.parse(raw);
    } catch {
      throw new Error(
        res.ok
          ? 'Respon layanan AI tidak sesuai format.'
          : 'Layanan AI sementara tidak dapat dijangkau.'
      );
    }

    if (!res.ok) {
      throw new Error(data.message || 'Gagal membuat deskripsi otomatis dengan AI.');
    }

    const text = (data.text || '').trim();
    if (!text) {
      throw new Error('AI tidak menghasilkan teks deskripsi. Coba lengkapi judul atau data terlebih dahulu.');
    }

    return { text };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Permintaan ke AI melewati batas waktu. Silakan coba lagi.');
    }
    throw err instanceof Error
      ? err
      : new Error('Terjadi kendala jaringan saat menghubungi layanan AI.');
  } finally {
    window.clearTimeout(timer);
  }
}
