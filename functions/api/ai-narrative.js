export async function onRequest({ request, env }) {
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' }
    });
  }
  try {
    const body = request.method === 'POST' ? await request.json().catch(() => ({})) : {};
    const prompt = body.prompt || body.text || body.description || 'Buatkan deskripsi singkat TPQ yang menarik dan islami.';

    const answer = await env.AI.run('@cf/meta/llama-3.1-8b-instruct', {
      messages: [
        { role: 'system', content: 'Anda adalah asisten penulis deskripsi dan laporan pendidikan TPQ berbahasa Indonesia yang sopan, ringkas, dan menarik.' },
        { role: 'user', content: prompt }
      ]
    });

    const text = answer.response || '';
    return new Response(JSON.stringify({
      status: 'ok', text, narrative: text, description: text, content: text, result: text, output: text, response: text
    }), { headers: { 'Content-Type': 'application/json' } });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: { 'Content-Type': 'application/json' } });
  }
}
