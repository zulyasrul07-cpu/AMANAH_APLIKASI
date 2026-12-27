const ALLOWED_TABLES = new Set([
  'lembaga', 'users', 'kelas', 'santri',
  'absensi_santri', 'absensi_ustadz', 'setoran',
  'raport', 'mutabaah', 'tagihan_spp', 'kas_umum',
]);

const SAFE_COLUMN_RE = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

export async function onRequestGet({ env }) {
  try {
    const tables = Array.from(ALLOWED_TABLES);
    const data = {};
    for (const table of tables) {
      const { results } = await env.DB.prepare(`SELECT * FROM ${table}`).all();
      data[table] = results || [];
    }

    return new Response(JSON.stringify({ status: 'ok', data }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ status: 'error', message: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const payload = await request.json();
    const { queue } = payload; // Berisi array perubahan dari mode offline/online

    if (Array.isArray(queue)) {
      for (const item of queue) {
        if (!item || typeof item !== 'object') continue;
        const { table, action, record } = item;
        if (!ALLOWED_TABLES.has(table) || !record || typeof record !== 'object' || Array.isArray(record)) {
          continue;
        }

        if (action === 'delete' && record.id) {
          await env.DB.prepare(`DELETE FROM ${table} WHERE id = ?`).bind(record.id).run();
        } else if (action === 'upsert') {
          const keys = Object.keys(record).filter((k) => SAFE_COLUMN_RE.test(k));
          if (keys.length === 0) continue;
          const values = keys.map((k) => {
            const v = record[k];
            if (typeof v === 'boolean') return v ? 1 : 0;
            if (v !== null && typeof v === 'object') return JSON.stringify(v);
            return v ?? null;
          });
          const placeholders = keys.map(() => '?').join(', ');
          const sql = `INSERT OR REPLACE INTO ${table} (${keys.join(', ')}) VALUES (${placeholders})`;
          await env.DB.prepare(sql).bind(...values).run();
        }
      }
    }

    return new Response(JSON.stringify({ status: 'synced' }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ status: 'error', message: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
