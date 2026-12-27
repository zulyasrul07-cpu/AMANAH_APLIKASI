export async function onRequestGet({ env }) {
  try {
    // 1. Cek apakah sudah ada data tersimpan di penyimpanan universal app_state
    const { results: stateRows } = await env.DB.prepare(`SELECT collection, data_json FROM app_state`).all();
    
    if (stateRows && stateRows.length > 0) {
      const data = {};
      for (const row of stateRows) {
        try {
          data[row.collection] = JSON.parse(row.data_json);
        } catch {
          data[row.collection] = [];
        }
      }
      return new Response(JSON.stringify({ status: 'ok', data }), {
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // 2. Jika masih kosong, ambil data awal dari tabel relasional
    const tables = [
      'lembaga', 'users', 'kelas', 'santri', 
      'absensi_santri', 'absensi_ustadz', 'setoran', 
      'raport', 'mutabaah', 'tagihan_spp', 'kas_umum'
    ];
    
    const data = {};
    for (const table of tables) {
      const { results } = await env.DB.prepare(`SELECT * FROM ${table}`).all();
      data[table] = results || [];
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

    // Ambil state saat ini dari D1
    const { results: stateRows } = await env.DB.prepare(`SELECT collection, data_json FROM app_state`).all();
    const currentState = {};
    for (const row of (stateRows || [])) {
      currentState[row.collection] = JSON.parse(row.data_json);
    }

    // KASUS A: Frontend mengirim seluruh snapshot state sekaligus (misal { state: {...} } atau { data: {...} })
    const fullState = payload.state || payload.data;
    if (fullState && typeof fullState === 'object' && !Array.isArray(fullState)) {
      for (const [col, val] of Object.entries(fullState)) {
        await env.DB.prepare(`INSERT OR REPLACE INTO app_state (collection, data_json, updated_at) VALUES (?, ?, ?)`)
          .bind(col, JSON.stringify(val), now)
          .run();
      }
      return new Response(JSON.stringify({ status: 'synced' }), {
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // KASUS B: Frontend mengirim antrean perubahan { queue: [...] }
    const queue = payload.queue || (Array.isArray(payload) ? payload : []);
    const touchedCollections = new Set();

    for (const item of queue) {
      const { table, action, record } = item;
      if (!table || !record) continue;

      if (!currentState[table]) {
        // Muat data awal dari tabel lama jika ada
        try {
          const { results } = await env.DB.prepare(`SELECT * FROM ${table}`).all();
          currentState[table] = results || [];
        } catch {
          currentState[table] = [];
        }
      }

      if (Array.isArray(currentState[table])) {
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
      } else {
        // Jika bentuknya objek tunggal (seperti pengaturan lembaga)
        currentState[table] = { ...currentState[table], ...record };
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
