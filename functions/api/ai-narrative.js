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
    if (!env.AI) {
      return new Response(
        JSON.stringify({ error: 'Binding Workers AI (AI) belum aktif di Cloudflare Pages' }),
        { status: 500, headers: { 'Content-Type': 'application/json' } }
      );
    }

    let rawInput = '';
    if (request.method === 'POST') {
      const textBody = await request.text().catch(() => '');
      try {
        const body = JSON.parse(textBody);
        const extracted =
          body.prompt ??
          body.text ??
          body.description ??
          body.input ??
          body.topic ??
          body.data ??
          body;
        rawInput = typeof extracted === 'string' ? extracted : JSON.stringify(extracted);
      } catch {
        rawInput = textBody;
      }
    }

    const promptText = (rawInput && rawInput.trim() && rawInput !== '{}')
      ? rawInput
      : 'Buatkan deskripsi singkat kegiatan dan profil TPQ yang sopan, islami, dan menarik.';

    const models = [
      '@cf/aisingapore/gemma-sea-lion-v4-27b-it',
      '@cf/meta/llama-3.3-70b-instruct-fp8-fast'
    ];

    let generatedText = '';
    let lastError = '';

    for (const model of models) {
      try {
        const aiResponse = await env.AI.run(model, {
          messages: [
            {
              role: 'system',
              content: 'Anda adalah asisten penulis narasi TPQ (Taman Pendidikan Al-Qur\'an) berbahasa Indonesia yang sopan, islami, jelas, dan ringkas.'
            },
            {
              role: 'user',
              content: `Buatkan deskripsi atau narasi berbahasa Indonesia berdasarkan data berikut:\n${promptText}`
            }
          ]
        });

        if (aiResponse && aiResponse.response) {
          generatedText = String(aiResponse.response);
          break;
        }
      } catch (e) {
        lastError = e.message;
      }
    }

    if (!generatedText) {
      return new Response(
        JSON.stringify({ error: lastError || 'Model AI gagal merespons' }),
        { status: 502, headers: { 'Content-Type': 'application/json' } }
      );
    }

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
