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
        JSON.stringify({ error: 'GEMINI_API_KEY belum diatur di Cloudflare Pages' }),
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
      (body.data ? JSON.stringify(body.data) : 'Deskripsi kegiatan dan profil TPQ');

    const host = 'https://googleapis.com';
    const path = '/v1beta/models/gemini-2.5-flash:generateContent';
    const fullUrl = 'https://' + host + path + '?key=' + apiKey;

    const response = await fetch(fullUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: `Buatkan deskripsi atau narasi berbahasa Indonesia yang sopan, jelas, dan menarik untuk keperluan administrasi/laporan TPQ berdasarkan data berikut:\n${promptText}`
              }
            ]
          }
        ]
      })
    });

    const result = await response.json();

    if (!response.ok) {
      return new Response(
        JSON.stringify({ error: result.error?.message || `Error API ${response.status}` }),
        { status: response.status, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const generatedText = result.candidates?.[0]?.content?.parts?.[0]?.text || '';

    return new Response(
      JSON.stringify({
        status: 'ok',
        text: generatedText,
        narrative: generatedText,
        description: generatedText,
        content: generatedText,
        result: generatedText,
        output: generatedText,
        response: generatedText,
        message: generatedText,
        data: generatedText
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
