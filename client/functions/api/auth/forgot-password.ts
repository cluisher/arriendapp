import { getCertmailConfig, type CertmailEnv } from "../../lib/certmail";


// ── Rate Limiting: máximo 5 peticiones por IP por 10 minutos ──
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const windowMs = 10 * 60 * 1000; // 10 minutos
  const maxRequests = 5;
  const entry = rateLimitMap.get(ip);
  if (!entry || entry.resetAt < now) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + windowMs });
    return true; // permitido
  }
  if (entry.count >= maxRequests) return false; // bloqueado
  entry.count++;
  return true; // permitido
}

export const onRequestPost: PagesFunction<CertmailEnv> = async (context) => {
  const clientIp = context.request.headers.get('CF-Connecting-IP') ||
                   context.request.headers.get('X-Real-IP') || 'unknown';
  if (!checkRateLimit(clientIp)) {
    return new Response(JSON.stringify({ error: 'Demasiadas solicitudes. Espere 10 minutos antes de intentar de nuevo.' }), {
      status: 429,
      headers: { 'Content-Type': 'application/json', 'Retry-After': '600' }
    });
  }

  try {
    const body: any = await context.request.json().catch(() => ({}));
    const email = (body.email || "").trim();
    if (!email) {
      return new Response(JSON.stringify({ error: "El correo electrónico es obligatorio" }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const html = `<!DOCTYPE html><html><body style="background:#0f172a;color:#f8fafc;font-family:sans-serif;padding:30px;">
    <div style="max-width:500px;margin:0 auto;background:#1e293b;padding:30px;border-radius:16px;border:1px solid #334155;">
      <h2 style="color:#fff;margin:0 0 10px;">Arriendapp</h2>
      <p style="color:#94a3b8;font-size:14px;">Recuperación de Contraseña</p>
      <p style="color:#cbd5e1;font-size:14px;">Tu código de seguridad es:</p>
      <div style="background:#0f172a;border:1px solid #3b82f6;border-radius:12px;padding:16px;text-align:center;margin:16px 0;">
        <span style="font-family:monospace;font-size:32px;font-weight:bold;letter-spacing:6px;color:#38bdf8;">${code}</span>
      </div>
      <p style="color:#94a3b8;font-size:12px;">Vence en 15 minutos. Si no solicitaste este cambio, ignora este mensaje.</p>
    </div></body></html>`;

    const cfg = await getCertmailConfig(context.env);
    const certmailKey = cfg.apiKey;
    const certmailUrl = cfg.apiUrl;

    if (!certmailKey) {
      return new Response(JSON.stringify({
        error: 'Falta configurar el secreto CERTMAIL_API_KEY en Cloudflare Pages (proyecto arriendapp) para enviar correos con Certmail.'
      }), { status: 503, headers: { 'Content-Type': 'application/json' } });
    }

    const cmRes = await fetch(`${certmailUrl}/v1/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${certmailKey}`,
        'Idempotency-Key': `arriendapp-reset-${email}-${code}-${Date.now()}`
      },
      body: JSON.stringify({
        subject: `Código de recuperación: ${code} - Arriendapp`,
        body_html: html,
        to: [{ email }],
        tracking: false,
        require_read_confirmation: false,
        metadata: { source: 'arriendapp', kind: 'password_reset' }
      })
    });
    const cmJson: any = await cmRes.json().catch(() => ({}));
    if (!cmRes.ok) {
      return new Response(JSON.stringify({
        error: 'Error enviando correo (Certmail): ' + (cmJson?.error?.message || cmJson?.error || cmRes.status)
      }), { status: 500, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response(JSON.stringify({ message: 'Código de recuperación enviado a su correo electrónico.', messageId: cmJson?.data?.id }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err?.message || "Error procesando solicitud" }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
};
