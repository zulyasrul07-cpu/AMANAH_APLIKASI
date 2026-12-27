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

    // Sediakan alias & format kolom ganda agar langsung terbaca oleh UI React
    data.ustadz = data.users.filter(u => u.role === 'ustadz').map(u => ({
      ...u, name: u.nama_lengkap, nama: u.nama_lengkap, phone: u.no_hp, baseSalary: u.gaji_pokok, allowance: u.tunjangan
    }));
    data.wali = data.users.filter(u => u.role === 'wali').map(u => ({
      ...u, name: u.nama_lengkap, nama: u.nama_lengkap, phone: u.no_hp
    }));
    data.santri = data.santri.map(s => ({
      ...s, name: s.nama_santri, nama: s.nama_santri, classId: s.kelas_id, waliId: s.wali_id
    }));
    data.kelas = data.kelas.map(k => ({
      ...k, name: k.nama_kelas, nama: k.nama_kelas, ustadzId: k.ustadz_id
    }));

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
      kas: 'kas_umum',
      settings: 'lembaga',
      pengaturan: 'lembaga'
    };

    // Kamus penerjemah nama field frontend -> kolom database D1
    const fieldMap = {
      name: 'nama_lengkap',
      nama: 'nama_lengkap',
      fullName: 'nama_lengkap',
      phone: 'no_hp',
      noHp: 'no_hp',
      gajiPokok: 'gaji_pokok',
      baseSalary: 'gaji_pokok',
      allowance: 'tunjangan',
      studentId: 'santri_id',
      santriId: 'santri_id',
      classId: 'kelas_id',
      kelasId: 'kelas_id',
      ustadzId: 'ustadz_id',
      teacherId: 'ustadz_id',
      waliId: 'wali_id',
      parentId: 'wali_id',
      date: 'tanggal',
      amount: 'nominal',
      note: 'keterangan',
      description: 'keterangan',
      category: 'kategori',
      type: 'jenis',
      month: 'bulan_tahun',
      bulan: 'bulan_tahun'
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

        // Terjemahkan semua kunci dari frontend ke format kolom D1
        const translated = {};
        for (const [key, val] of Object.entries(record)) {
          const mappedKey = fieldMap[key] || key;
          translated[mappedKey] = val;
        }

        const now = Date.now();
        const today = new Date().toISOString().split('T')[0];

        if (!translated.id) {
          translated.id = targetTable === 'lembaga' ? 1 : `${targetTable}_${now}_${Math.random().toString(36).slice(2, 6)}`;
        }
        if (validColumns.includes('updated_at') && !translated.updated_at) translated.updated_at = now;
        if (validColumns.includes('tanggal') && !translated.tanggal) translated.tanggal = today;

        // Penyesuaian khusus tiap tabel
        if (targetTable === 'lembaga') {
          translated.id = 1;
          if (!translated.nama_tpq) translated.nama_tpq = record.nama_tpq || record.nama || record.name || 'TPQ Amanah';
        }
        if (targetTable === 'users') {
          if (!translated.role) translated.role = (table === 'ustadz' || table === 'wali') ? table : 'wali';
          if (!translated.username) translated.username = record.username || record.email || translated.no_hp || String(translated.id);
          if (!translated.password) translated.password = record.password || '123456';
          if (!translated.nama_lengkap) translated.nama_lengkap = 'Pengguna';
        }
        if (targetTable === 'kelas') {
          if (!translated.nama_kelas) translated.nama_kelas = record.nama_kelas || record.nama || record.name || 'Kelas Baru';
        }
        if (targetTable === 'santri') {
          if (!translated.nis) translated.nis = record.nis || ('NIS-' + Math.floor(10000 + Math.random() * 90000));
          if (!translated.nama_santri) translated.nama_santri = record.nama_santri || record.nama || record.name || 'Santri';
        }
        if (targetTable === 'absensi_santri' && translated.status) {
          const s = String(translated.status).toUpperCase();
          translated.status = ['H', 'I', 'S', 'A'].includes(s) ? s : s.charAt(0);
        }

        const filteredKeys = Object.keys(translated).filter(k => validColumns.includes(k));
        if (filteredKeys.length === 0) continue;

        const values = filteredKeys.map(k => 
          typeof translated[k] === 'object' && translated[k] !== null 
            ? JSON.stringify(translated[k]) 
            : translated[k]
        );

        const placeholders = filteredKeys.map(() => '?').join(', ');
        const sql = `INSERT OR REPLACE INTO ${targetTable} (${filteredKeys.join(', ')}) VALUES (${placeholders})`;
        await env.DB.prepare(sql).bind(...values).run();
      } catch (itemErr) {
        errors.push({ table: item.table, error: itemErr.message });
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
