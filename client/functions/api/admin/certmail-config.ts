import { getCertmailConfig, type CertmailEnv } from '../../lib/certmail';

function maskKey(key: string): string {
  if (!key) return '';
  if (key.length <= 14) return '••••' + key.slice(-4);
  return `${key.slice(0, 10)}••••••${key.slice(-4)}`;
}

async function isSuperAdmin(db: any, body: any): Promise<boolean> {
  if (!db) return false;
  const userId = String(body?.userId || '').trim();
  const email = String(body?.userEmail || '').trim().toLowerCase();
  if (!userId && !email) return false;

  try {
    const row: any = userId
      ? await db.prepare('SELECT role FROM users WHERE id = ? LIMIT 1').bind(userId).first()
      : await db.prepare('SELECT role FROM users WHERE LOWER(email) = ? LIMIT 1').bind(email).first();
    if (row?.role === 'SuperAdmin') return true;
  } catch {
    // fallback if users table check fails
  }
  return body?.role === 'SuperAdmin' && email === 'luishernandezbernal@hotmail.com';
}

export const onRequestGet: PagesFunction<CertmailEnv> = async (context) => {
  const cfg = await getCertmailConfig(context.env);
  return new Response(JSON.stringify({
    configured: Boolean(cfg.apiKey),
    maskedKey: maskKey(cfg.apiKey),
    apiUrl: cfg.apiUrl,
    source: cfg.source,
    updatedAt: cfg.updatedAt || null
  }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' }
  });
};

export const onRequestPost: PagesFunction<CertmailEnv> = async (context) => {
  const db = context.env.DB || context.env.arriendapp_db;
  if (!db) {
    return new Response(JSON.stringify({ error: 'Base de datos D1 no configurada' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const body: any = await context.request.json().catch(() => null);
  if (!body) {
    return new Response(JSON.stringify({ error: 'Cuerpo JSON inválido' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const authorized = await isSuperAdmin(db, body);
  if (!authorized) {
    return new Response(JSON.stringify({ error: 'Solo el SuperAdmin puede modificar la clave de Certmail.' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const apiKey = String(body.apiKey || '').trim();
  const apiUrl = String(body.apiUrl || 'https://certmail-api.luchonintendo64.workers.dev').trim().replace(/\/+$/, '');

  if (!apiKey) {
    return new Response(JSON.stringify({ error: 'La API Key de Certmail no puede estar vacía.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  await db.prepare(`
    CREATE TABLE IF NOT EXISTS platform_config (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT
    )
  `).run();

  const now = new Date().toISOString();
  await db.prepare(`
    INSERT INTO platform_config (key, value_json, updated_at)
    VALUES ('certmail', ?, ?)
    ON CONFLICT(key) DO UPDATE SET
      value_json = excluded.value_json,
      updated_at = excluded.updated_at
  `).bind(JSON.stringify({ apiKey, apiUrl }), now).run();

  return new Response(JSON.stringify({
    success: true,
    configured: true,
    maskedKey: maskKey(apiKey),
    apiUrl,
    source: 'd1',
    updatedAt: now
  }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' }
  });
};
