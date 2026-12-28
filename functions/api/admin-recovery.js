const RECOVERY_COL = 'adminRecovery';

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

function toHex(buffer) {
  const bytes = new Uint8Array(buffer);
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex) {
  if (typeof hex !== 'string' || hex.length % 2 !== 0) return null;
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    const byte = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    if (Number.isNaN(byte)) return null;
    bytes[i] = byte;
  }
  return bytes;
}

function timingSafeEqualBytes(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function timingSafeEqualText(a, b) {
  const enc = new TextEncoder();
  const ab = enc.encode(String(a ?? ''));
  const bb = enc.encode(String(b ?? ''));
  if (ab.length !== bb.length) return false;
  return timingSafeEqualBytes(ab, bb);
}

function normalizeRecoveryKey(raw) {
  return String(raw ?? '').trim().replace(/\s+/g, '');
}

async function hashRecoveryKey(secret, saltHex) {
  const enc = new TextEncoder();
  const saltBytes = hexToBytes(saltHex);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(normalizeRecoveryKey(secret)),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return toHex(derived);
}

async function getStateValue(env, collection) {
  const row = await env.DB.prepare(`SELECT data_json FROM app_state WHERE collection = ?`)
    .bind(collection)
    .first();
  if (!row || !row.data_json) return null;
  try {
    return JSON.parse(row.data_json);
  } catch {
    return null;
  }
}

async function setStateValue(env, collection, value) {
  await env.DB.prepare(`INSERT OR REPLACE INTO app_state (collection, data_json, updated_at) VALUES (?, ?, ?)`)
    .bind(collection, JSON.stringify(value), Date.now())
    .run();
}

export async function onRequestGet({ env }) {
  try {
    const envKey = normalizeRecoveryKey(env.ADMIN_RECOVERY_KEY);
    const saved = await getStateValue(env, RECOVERY_COL);
    const hasEnv = envKey.length >= 6;
    const hasSaved = Boolean(saved && saved.salt && saved.hash);
    const source = hasEnv && hasSaved ? 'env+saved' : hasEnv ? 'env' : hasSaved ? 'saved' : 'none';
    return jsonResponse({
      status: 'ok',
      configured: hasEnv || hasSaved,
      source,
      updatedAt: saved?.updatedAt ?? null,
    });
  } catch {
    return jsonResponse({ status: 'error', message: 'Gagal memeriksa status pemulihan admin.' }, 500);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return jsonResponse({ status: 'error', message: 'Format permintaan tidak valid.' }, 400);
    }

    const action = body.action === 'setup' ? 'setup' : 'recover';
    const rawUsers = await getStateValue(env, 'users');
    const users = Array.isArray(rawUsers) ? rawUsers : [];

    if (action === 'setup') {
      const currentPassword = String(body.currentPassword ?? '');
      const recoveryKey = normalizeRecoveryKey(body.recoveryKey);
      const adminUserId = typeof body.adminUserId === 'string' ? body.adminUserId : '';

      const adminUser =
        users.find((u) => u && u.role === 'admin' && (!adminUserId || u.id === adminUserId)) ||
        users.find((u) => u && u.role === 'admin');

      if (!adminUser) {
        return jsonResponse({ status: 'error', message: 'Akun admin tidak ditemukan di server.' }, 404);
      }
      if (!currentPassword || !timingSafeEqualText(String(adminUser.password ?? ''), currentPassword)) {
        return jsonResponse({ status: 'error', message: 'Password admin saat ini tidak sesuai.' }, 401);
      }
      if (recoveryKey.length < 8) {
        return jsonResponse({ status: 'error', message: 'Kode pemulihan minimal 8 karakter.' }, 400);
      }

      const saltBytes = crypto.getRandomValues(new Uint8Array(16));
      const salt = toHex(saltBytes);
      const hash = await hashRecoveryKey(recoveryKey, salt);
      const updatedAt = new Date().toISOString();

      await setStateValue(env, RECOVERY_COL, {
        algo: 'pbkdf2-sha256',
        salt,
        hash,
        updatedAt,
      });

      return jsonResponse({
        status: 'saved',
        configured: true,
        updatedAt,
        message: 'Kode pemulihan admin berhasil disimpan dengan aman di server.',
      });
    }

    // Action: recover
    const recoveryKey = normalizeRecoveryKey(body.recoveryKey);
    const newPassword = String(body.newPassword ?? '');
    const rawNewUsername = typeof body.newUsername === 'string' ? body.newUsername.trim().toLowerCase().replace(/\s+/g, '.') : '';

    if (!recoveryKey) {
      return jsonResponse({ status: 'error', message: 'Masukkan Kode Pemulihan Admin.' }, 400);
    }
    if (newPassword.length < 6) {
      return jsonResponse({ status: 'error', message: 'Password admin baru minimal 6 karakter.' }, 400);
    }

    const envKey = normalizeRecoveryKey(env.ADMIN_RECOVERY_KEY);
    const saved = await getStateValue(env, RECOVERY_COL);
    const hasEnv = envKey.length >= 6;
    const hasSaved = Boolean(saved && saved.salt && saved.hash && saved.algo === 'pbkdf2-sha256');

    if (!hasEnv && !hasSaved) {
      return jsonResponse(
        {
          status: 'not_configured',
          message:
            'Kode Pemulihan Admin belum diatur. Atur terlebih dahulu di menu Profil Saya Admin atau tambahkan secret ADMIN_RECOVERY_KEY pada Environment Variables hosting Anda.',
        },
        400
      );
    }

    let valid = false;
    if (hasEnv && timingSafeEqualText(envKey, recoveryKey)) {
      valid = true;
    }
    if (!valid && hasSaved) {
      const candidateHash = await hashRecoveryKey(recoveryKey, saved.salt);
      const expectedBytes = hexToBytes(saved.hash);
      const candidateBytes = hexToBytes(candidateHash);
      if (timingSafeEqualBytes(expectedBytes, candidateBytes)) {
        valid = true;
      }
    }

    if (!valid) {
      return jsonResponse({ status: 'error', message: 'Kode Pemulihan Admin tidak valid.' }, 401);
    }

    const adminIdx = users.findIndex((u) => u && u.role === 'admin' && String(u.username || '').toLowerCase() === 'admin');
    const targetIdx = adminIdx >= 0 ? adminIdx : users.findIndex((u) => u && u.role === 'admin');

    if (targetIdx < 0) {
      return jsonResponse({ status: 'error', message: 'Tidak ada akun administrator yang terdaftar di database server.' }, 404);
    }

    const targetAdmin = { ...users[targetIdx] };
    const finalUsername = rawNewUsername || String(targetAdmin.username || 'admin');

    if (finalUsername.length < 3) {
      return jsonResponse({ status: 'error', message: 'Username baru minimal 3 karakter.' }, 400);
    }

    const duplicate = users.some(
      (u, idx) => idx !== targetIdx && u && String(u.username || '').toLowerCase() === finalUsername
    );
    if (duplicate) {
      return jsonResponse(
        { status: 'error', message: `Username "${finalUsername}" sudah digunakan oleh akun lain.` },
        409
      );
    }

    targetAdmin.username = finalUsername;
    targetAdmin.password = newPassword;
    targetAdmin.aktif = true;

    const updatedUsers = [...users];
    updatedUsers[targetIdx] = targetAdmin;
    await setStateValue(env, 'users', updatedUsers);

    return jsonResponse({
      status: 'recovered',
      username: targetAdmin.username,
      nama: targetAdmin.nama || 'Administrator',
      message: 'Akun admin berhasil dipulihkan. Silakan masuk dengan username dan password baru Anda.',
    });
  } catch {
    return jsonResponse({ status: 'error', message: 'Gagal memproses pemulihan akun admin.' }, 500);
  }
}
