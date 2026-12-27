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
    const queue = payload.queue || (Array.isArray(payload) ? payload : []);

    const tableMap = {
      ustadz: 'users',
      wali: 'users',
      pengguna: 'users',
      absensi: 'absensi_santri',
      hafalan: 'setoran',
      spp: 'tagihan_spp',
      kas: 'kas_umum'
    };

    const errors = [];

    for (const item of queue) {
      try {
        let { table, action, record } = item;
        if (!table || !record) continue;

        const targetTable = tableMap[table] || table;

        if (action === 'delete' && record.id) {
          await env.DB.prepare(`DELETE FROM ${targetTable} WHERE id = ?`).bind(record.id).run();
          continue;
        }

        const { results: cols } = await env.DB.prepare(`PRAGMA table_info(${targetTable})`).all();
        const validColumns = cols.map(c => c.name);
        if (validColumns.length === 0) continue;

        const cleanRecord = { ...record };
        const now = Date.now();
        const today = new Date().toISOString().split('T')[0];

        // Normalisasi agar tidak pernah gagal karena kolom NOT NULL
        if (!cleanRecord.id) cleanRecord.id = `${targetTable}_${now}_${Math.random().toString(36).slice(2, 6)}`;
        if (validColumns.includes('updated_at') && !cleanRecord.updated_at) cleanRecord.updated_at = now;
        if (validColumns.includes('tanggal') && !cleanRecord.tanggal) cleanRecord.tanggal = today;

        if (targetTable === 'users') {
          if (!cleanRecord.role) cleanRecord.role = (table === 'ustadz' || table === 'wali') ? table : 'wali';
          if (!cleanRecord.username) cleanRecord.username = cleanRecord.email || cleanRecord.no_hp || cleanRecord.id;
          if (!cleanRecord.password) cleanRecord.password = '123456';
          if (!cleanRecord.nama_lengkap) cleanRecord.nama_lengkap = cleanRecord.nama || cleanRecord.name || 'Pengguna';
        }
        if (targetTable === 'kelas' && !cleanRecord.nama_kelas) {
          cleanRecord.nama_kelas = cleanRecord.nama || cleanRecord.name || 'Kelas Baru';
        }
        if (targetTable === 'santri') {
          if (!cleanRecord.nis) cleanRecord.nis = 'NIS-' + Math.floor(10000 + Math.random() * 90000);
          if (!cleanRecord.nama_santri) cleanRecord.nama_santri = cleanRecord.nama || cleanRecord.name || 'Santri';
        }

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
      } catch (itemErr) {
        errors.push({ item, error: itemErr.message });
      }
    }

    return new Response(JSON.stringify({ status: 'synced', errors }), {
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err) {
    return new Response(JSON.stringify({ status: 'error', message: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}
