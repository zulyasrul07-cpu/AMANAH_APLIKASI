export async function onRequestPost({ request, env }) {
  try {
    if (!env.GEMINI_API_KEY) {
      return new Response(
        JSON.stringify({ error: 'GEMINI_API_KEY belum diatur di Cloudflare Pages' }),
        { status: 500, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const body = await request.json();
    // Menangkap teks prompt dari berbagai kemungkinan nama variabel yang dikirim frontend
    const promptText =
      body.prompt ||
      body.text ||
      body.description ||
      body.input ||
      (body.data ? JSON.stringify(body.data) : JSON.stringify(body));

    const systemInstruction =
      'Anda adalah asisten penulis deskripsi profesional berbahasa Indonesia yang jelas, ringkas, menarik, dan informatif.';

    const response = await fetch(
      `https://googleapis.com{env.GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [{ text: `${systemInstruction}\n\nBuatkan deskripsi/narasi untuk:\n${promptText}` }]
            }
          ]
        })
      }
    );

    const result = await response.json();

    if (!response.ok) {
      return new Response(
        JSON.stringify({ error: result.error?.message || 'Gagal menghubungi Gemini API' }),
        { status: response.status, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const generatedText =
      result.candidates?.[0]?.content?.parts?.[0]?.text || '';

    // Mengembalikan berbagai properti umum agar langsung terbaca oleh kode frontend
    return new Response(
      JSON.stringify({
        text: generatedText,
        narrative: generatedText,
        description: generatedText,
        result: generatedText
      }),
      { headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
}
