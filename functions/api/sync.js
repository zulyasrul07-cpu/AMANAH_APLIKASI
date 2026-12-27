export async function onRequestGet({ env }) {
  try {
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

    // Sediakan alias agar kompatibel dengan berbagai struktur frontend
    data.ustadz = data.users.filter(u => u.role === 'ustadz');
    data.wali = data.users.filter(u => u.role === 'wali');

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
    const { queue } = payload;

    // Pemetaan nama tabel dari frontend ke tabel asli di D1
    const tableMap = {
      ustadz: 'users',
      wali: 'users',
      pengguna: 'users',
      absensi: 'absensi_santri',
      hafalan: 'setoran',
      spp: 'tagihan_spp',
      kas: 'kas_umum'
    };

    if (Array.isArray(queue)) {
      for (const item of queue) {
        let { table, action, record } = item;
        if (!table || !record) continue;

        const targetTable = tableMap[table] || table;

        if (action === 'delete' && record.id) {
          await env.DB.prepare(`DELETE FROM ${targetTable} WHERE id = ?`).bind(record.id).run();
          continue;
        }

        if (action === 'upsert') {
          // Ambil daftar kolom asli yang ada di tabel D1 agar tidak error jika frontend kirim field ekstra
          const { results: cols } = await env.DB.prepare(`PRAGMA table_info(${targetTable})`).all();
          const validColumns = cols.map(c => c.name);
          if (validColumns.length === 0) continue;

          // Normalisasi data khusus jika masuk ke tabel users
          const cleanRecord = { ...record };
          if (targetTable === 'users') {
            if (!cleanRecord.role && (table === 'ustadz' || table === 'wali')) cleanRecord.role = table;
            if (!cleanRecord.username) cleanRecord.username = cleanRecord.email || cleanRecord.nis || cleanRecord.no_hp || cleanRecord.id;
            if (!cleanRecord.password) cleanRecord.password = '123456';
            if (!cleanRecord.nama_lengkap) cleanRecord.nama_lengkap = cleanRecord.nama || cleanRecord.name || 'Pengguna';
          }

          // Saring hanya kolom yang cocok dengan tabel D1
          const filteredKeys = Object.keys(cleanRecord).filter(k => validColumns.includes(k));
          if (filteredKeys.length === 0) continue;

          const values = filteredKeys.map(k => 
            typeof cleanRecord[k] === 'object' && cleanRecord[k] !== null 
              ? JSON.stringify(cleanRecord[k]) 
              : cleanRecord[k]
          );

          const placeholders = filteredKeys.map(() => '?').join(', ');
          const sql = `INSERT OR REPLACE INTO ${targetTable} (${filteredKeys.join(', ')}) VALUES (${placeholders})`;
          await env.DB.prepare(sql).bind(...values).run();
        }
      }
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
