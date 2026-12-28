const INTERNAL_BLOCKED_KEYS = new Set([
  'adminRecovery',
  'admin_recovery',
  '__proto__',
  'constructor',
  'prototype',
]);

const PHOTO_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;
const MAX_SELFIE_DATA_URL_LENGTH = 260000;

function purgeExpiredTeacherPhotos(records, nowMs = Date.now()) {
  if (!Array.isArray(records)) return { records, purged: 0 };
  let purged = 0;
  const nowIso = new Date(nowMs).toISOString();
  const next = records.map((row) => {
    if (!row || typeof row !== 'object') return row;
    const photo = typeof row.swafotoDataUrl === 'string' ? row.swafotoDataUrl : '';
    if (!photo) return row;

    const validFormat =
      photo.length <= MAX_SELFIE_DATA_URL_LENGTH &&
      (photo.startsWith('data:image/jpeg;base64,') || photo.startsWith('data:image/webp;base64,'));

    let expiryMs = null;
    if (typeof row.fotoExpiredAt === 'string') {
      const p = Date.parse(row.fotoExpiredAt);
      if (Number.isFinite(p)) expiryMs = p;
    }
    if (expiryMs === null) {
      const ref =
        typeof row.diajukanPada === 'string'
          ? row.diajukanPada
          : typeof row.tanggal === 'string'
          ? `${row.tanggal}T00:00:00Z`
          : '';
      const p = Date.parse(ref);
      if (Number.isFinite(p)) expiryMs = p + PHOTO_RETENTION_MS;
    }

    if (!validFormat || (expiryMs !== null && nowMs >= expiryMs)) {
      purged += 1;
      const copy = { ...row };
      delete copy.swafotoDataUrl;
      copy.fotoDihapusOtomatis = true;
      copy.fotoDihapusPada = nowIso;
      return copy;
    }
    return row;
  });
  return { records: next, purged };
}

export async function onRequestGet({ env }) {
  try {
    const data = {};
    const { results: stateRows } = await env.DB.prepare(`SELECT collection, data_json FROM app_state`).all();
    
    if (stateRows && stateRows.length > 0) {
      for (const row of stateRows) {
        if (INTERNAL_BLOCKED_KEYS.has(row.collection)) continue;
        try {
          const parsed = JSON.parse(row.data_json);
          // Abaikan jika isinya array kosong [] atau null agar frontend memuat data awal
          if (Array.isArray(parsed) && parsed.length === 0) continue;
          if (row.collection === 'absensiUstadz' && Array.isArray(parsed)) {
            const cleaned = purgeExpiredTeacherPhotos(parsed);
            if (cleaned.purged > 0) {
              await env.DB.prepare(`INSERT OR REPLACE INTO app_state (collection, data_json, updated_at) VALUES (?, ?, ?)`)
                .bind('absensiUstadz', JSON.stringify(cleaned.records), Date.now()).run();
            }
            data[row.collection] = cleaned.records;
            continue;
          }
          if (parsed !== null && parsed !== undefined) {
            data[row.collection] = parsed;
          }
        } catch {}
      }
    }

    return new Response(JSON.stringify({ status: 'ok', data }), {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      }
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

    // 1. Jika payload berisi antrean { queue: [...] }
    if (Array.isArray(payload.queue)) {
      const touched = new Set();
      for (const item of payload.queue) {
        const { table, action, record } = item;
        if (!table || INTERNAL_BLOCKED_KEYS.has(table) || !record) continue;
        if (!Array.isArray(currentState[table])) currentState[table] = [];

        if (action === 'delete') {
          currentState[table] = currentState[table].filter(r => r.id !== record.id);
        } else {
          const idx = currentState[table].findIndex(r => r.id === record.id);
          if (idx >= 0) currentState[table][idx] = { ...currentState[table][idx], ...record };
          else currentState[table].push(record);
        }
        touched.add(table);
      }
      for (const col of touched) {
        const valueToSave =
          col === 'absensiUstadz'
            ? purgeExpiredTeacherPhotos(currentState[col], now).records
            : currentState[col];
        await env.DB.prepare(`INSERT OR REPLACE INTO app_state (collection, data_json, updated_at) VALUES (?, ?, ?)`)
          .bind(col, JSON.stringify(valueToSave), now).run();
      }
    }

    // 2. Jika payload berisi snapshot (baik dibungkus state/data maupun langsung kunci koleksi di root)
    const snapshot = (payload.state && typeof payload.state === 'object') ? payload.state
                   : (payload.data && typeof payload.data === 'object') ? payload.data
                   : payload;

    const ignoredKeys = new Set([
      'queue',
      'state',
      'data',
      'status',
      'action',
      'table',
      'record',
      ...INTERNAL_BLOCKED_KEYS,
    ]);
    for (const [col, val] of Object.entries(snapshot)) {
      if (ignoredKeys.has(col) || val === null || val === undefined) continue;
      // Jangan timpa data yang sudah ada dengan array kosong []
      if (Array.isArray(val) && val.length === 0 && Array.isArray(currentState[col]) && currentState[col].length > 0) {
        continue;
      }
      const valueToSave =
        col === 'absensiUstadz' && Array.isArray(val)
          ? purgeExpiredTeacherPhotos(val, now).records
          : val;
      await env.DB.prepare(`INSERT OR REPLACE INTO app_state (collection, data_json, updated_at) VALUES (?, ?, ?)`)
        .bind(col, JSON.stringify(valueToSave), now).run();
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
