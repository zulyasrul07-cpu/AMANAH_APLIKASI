export async function onRequest(context) {
  const { request, env } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type'
      }
    });
  }

  try {
    const apiKey = env.GEMINI_API_KEY || env.VITE_GEMINI_API_KEY;
    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: 'GEMINI_API_KEY belum terbaca di Cloudflare Pages' }),
        { status: 500, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const body = request.method === 'POST' ? await request.json().catch(() => ({})) : {};
    const promptText =
      body.prompt ||
      body.text ||
      body.description ||
      body.input ||
      body.topic ||
      (body.data ? JSON.stringify(body.data) : JSON.stringify(body));

    // Alamat disusun bertahap agar tidak terpotong
    const domain = ['generativelanguage', 'googleapis', 'com'].join('.');
    const models = ['gemini-2.5-flash', 'gemini-2.0-flash'];
    let lastError = null;

    for (const model of models) {
      const apiUrl = `https://${domain}/v1beta/models/${model}:generateContent?key=${apiKey}`;
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `Buatkan deskripsi atau narasi berbahasa Indonesia yang sopan, jelas, dan menarik untuk keperluan TPQ berdasarkan data berikut:\n${promptText}`
                }
              ]
            }
          ]
        })
      });

      const result = await response.json();

      if (response.ok) {
        const generatedText = result.candidates?.[0]?.content?.parts?.[0]?.text || '';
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
      lastError = result.error?.message || `HTTP ${response.status}`;
    }

    return new Response(
      JSON.stringify({ error: lastError || 'Gagal memanggil Gemini API' }),
      { status: 502, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
}
