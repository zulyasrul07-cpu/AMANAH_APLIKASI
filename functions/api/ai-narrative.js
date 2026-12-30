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
        JSON.stringify({ error: 'Binding Workers AI dengan nama AI belum diatur di Cloudflare Pages' }),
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
      (body.data ? JSON.stringify(body.data) : 'Buatkan deskripsi singkat kegiatan dan profil TPQ yang sopan dan menarik.');

    const aiResponse = await env.AI.run('@cf/meta/llama-3.1-8b-instruct', {
      messages: [
        {
          role: 'system',
          content: 'Anda adalah asisten penulis narasi dan administrasi TPQ (Taman Pendidikan Al-Qur\'an) berbahasa Indonesia yang sopan, islami, jelas, dan ringkas.'
        },
        {
          role: 'user',
          content: `Buatkan deskripsi atau narasi berdasarkan informasi berikut:\n${promptText}`
        }
      ]
    });

    const generatedText = aiResponse.response || '';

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
