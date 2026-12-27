export async function onRequestGet({ env }) {
  try {
    const tables = [
      'lembaga', 'users', 'kelas', 'santri', 
      'absensi_santri', 'absensi_ustadz', 'setoran', 
      'raport', 'mutabaah', 'tagihan_spp', 'kas_umum'
    ];
    
    // 1. Mulai dengan mengambil data dari tabel relasional dasar
    const data = {};
    for (const table of tables) {
      try {
        const { results } = await env.DB.prepare(`SELECT * FROM ${table}`).all();
        if (results && results.length > 0) {
          data[table] = results;
        }
      } catch {}
    }

    // 2. Gabungkan (overlay) dengan data terbaru dari app_state tanpa menghapus koleksi lain
    const { results: stateRows } = await env.DB.prepare(`SELECT collection, data_json FROM app_state`).all();
    if (stateRows && stateRows.length > 0) {
      for (const row of stateRows) {
        try {
          const parsed = JSON.parse(row.data_json);
          // Hanya masukkan jika datanya valid dan tidak null
          if (parsed !== null && parsed !== undefined) {
            data[row.collection] = parsed;
          }
        } catch {}
      }
    }

    return new Response(JSON.stringify({ status: 'ok', data }), {
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err) {
    return new Response(JSON.stringify({ status: 'error', message: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const payload = await request.json();
    const now = Date.now();

    const { results: stateRows } = await env.DB.prepare(`SELECT collection, data_json FROM app_state`).all();
    const currentState = {};
    for (const row of (stateRows || [])) {
      try {
        currentState[row.collection] = JSON.parse(row.data_json);
      } catch {}
    }

    // Simpan seluruh snapshot state jika dikirim oleh frontend (abaikan nilai null)
    const fullState = payload.state || payload.data;
    if (fullState && typeof fullState === 'object' && !Array.isArray(fullState)) {
      for (const [col, val] of Object.entries(fullState)) {
        if (val === null || val === undefined) continue;
        await env.DB.prepare(`INSERT OR REPLACE INTO app_state (collection, data_json, updated_at) VALUES (?, ?, ?)`)
          .bind(col, JSON.stringify(val), now)
          .run();
      }
    }

    // Proses antrean queue jika ada
    const queue = payload.queue || (Array.isArray(payload) ? payload : []);
    const touchedCollections = new Set();

    for (const item of queue) {
      const { table, action, record } = item;
      if (!table || !record) continue;

      if (!Array.isArray(currentState[table])) {
        try {
          const { results } = await env.DB.prepare(`SELECT * FROM ${table}`).all();
          currentState[table] = results || [];
        } catch {
          currentState[table] = [];
        }
      }

      if (action === 'delete') {
        currentState[table] = currentState[table].filter(r => r.id !== record.id);
      } else {
        const idx = currentState[table].findIndex(r => r.id === record.id);
        if (idx >= 0) {
          currentState[table][idx] = { ...currentState[table][idx], ...record };
        } else {
          currentState[table].push(record);
        }
      }
      touchedCollections.add(table);
    }

    for (const col of touchedCollections) {
      await env.DB.prepare(`INSERT OR REPLACE INTO app_state (collection, data_json, updated_at) VALUES (?, ?, ?)`)
        .bind(col, JSON.stringify(currentState[col]), now)
        .run();
    }

    return new Response(JSON.stringify({ status: 'synced' }), {
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err) {
    return new Response(JSON.stringify({ status: 'error', message: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}
