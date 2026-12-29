export async function onRequestPost({ request, env }) {
  try {
    const apiKey = env.GEMINI_API_KEY || env.VITE_GEMINI_API_KEY;
    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: 'GEMINI_API_KEY belum terbaca di Cloudflare Pages' }),
        { status: 500, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const body = await request.json().catch(() => ({}));
    const promptText =
      body.prompt ||
      body.text ||
      body.description ||
      body.input ||
      body.topic ||
      (body.data ? JSON.stringify(body.data) : JSON.stringify(body));

    const systemInstruction =
      'Anda adalah asisten penulis deskripsi dan laporan pendidikan TPQ berbahasa Indonesia yang sopan, jelas, ringkas, dan menarik.';

    const requestBody = JSON.stringify({
      contents: [
        {
          parts: [
            {
              text: `${systemInstruction}\n\nBuatkan deskripsi/narasi untuk data berikut:\n${promptText}`
            }
          ]
        }
      ]
    });

    // Coba menggunakan gemini-2.5-flash terlebih dahulu, dengan fallback ke gemini-2.0-flash
    const models = ['gemini-2.5-flash', 'gemini-2.0-flash'];
    let lastError = null;

    for (const model of models) {
      const url = `https://googleapis.com{model}:generateContent?key=${apiKey}`;
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: requestBody
      });

      const result = await response.json();

      if (response.ok) {
        const generatedText =
          result.candidates?.[0]?.content?.parts?.[0]?.text || '';

        return new Response(
          JSON.stringify({
            status: 'ok',
            text: generatedText,
            narrative: generatedText,
            description: generatedText,
            content: generatedText,
            result: generatedText
          }),
          { headers: { 'Content-Type': 'application/json' } }
        );
      }
      lastError = result.error?.message || `Error HTTP ${response.status}`;
    }

    return new Response(
      JSON.stringify({ error: lastError || 'Gagal menghubungi Gemini API' }),
      { status: 502, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
}
