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
  // ── Verificar rate limit por IP ──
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
    const emailRegex = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
    if (!email || !emailRegex.test(email)) {
      return new Response(JSON.stringify({ error: "El correo es obligatorio" }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    const code = (body.code && /^\d{6}$/.test(body.code)) ? body.code : Math.floor(100000 + Math.random() * 900000).toString();
    const title = body.title || "Código de Verificación";
    const subtitle = body.subtitle || "Segundo Factor (MFA) y Firma Electrónica";
    const subject = body.subject || `Código de verificación: ${code} - Arriendapp`;

    const html = `<!DOCTYPE html><html><body style="background:#0f172a;color:#f8fafc;font-family:sans-serif;padding:30px;">
    <div style="max-width:520px;margin:0 auto;background:#1e293b;padding:32px;border-radius:20px;border:1px solid #334155;box-shadow:0 20px 25px -5px rgba(0,0,0,0.5);">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:20px;">
        <div style="width:36px;height:36px;background:#2563eb;border-radius:10px;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:bold;font-size:18px;text-align:center;line-height:36px;">A</div>
        <h2 style="color:#ffffff;margin:0;font-size:20px;">Arriendapp</h2>
      </div>
      <div style="background:#0f172a;border-left:4px solid #2563eb;padding:12px 16px;border-radius:8px;margin-bottom:20px;">
        <h3 style="color:#60a5fa;margin:0 0 4px;font-size:15px;">${title}</h3>
        <p style="color:#94a3b8;margin:0;font-size:12px;">${subtitle}</p>
      </div>
      <p style="color:#cbd5e1;font-size:14px;line-height:1.6;">
        Para completar su proceso de <strong>autenticación o firma electrónica de contrato</strong> con plena validez probatoria (Ley 527 de 1999), ingrese el siguiente código de seguridad OTP de 6 dígitos:
      </p>
      <div style="background:#0f172a;border:1px solid #10b981;border-radius:16px;padding:20px;text-align:center;margin:24px 0;">
        <span style="font-family:monospace,Courier,monospace;font-size:38px;font-weight:bold;color:#10b981;letter-spacing:6px;user-select:all;">${code}</span>
      </div>
      <p style="color:#94a3b8;font-size:12px;line-height:1.5;">
        🔒 Este código es confidencial y vence en <strong>10 minutos</strong>. No lo comparta con nadie.<br>
        Si usted no solicitó este código, ignore este mensaje.
      </p>
      <div style="margin-top:24px;padding-top:16px;border-top:1px solid #334155;text-align:center;color:#64748b;font-size:11px;">
        Arriendapp Colombia • Plataforma Inmobiliaria Legal y Contratos Digitales
      </div>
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
        'Idempotency-Key': `arriendapp-otp-${email}-${code}-${Date.now()}`
      },
      body: JSON.stringify({
        subject,
        body_html: html,
        to: [{ email }],
        tracking: false,
        require_read_confirmation: false,
        metadata: { source: 'arriendapp', kind: 'otp' }
      })
    });
    const cmJson: any = await cmRes.json().catch(() => ({}));
    if (!cmRes.ok) {
      return new Response(JSON.stringify({
        error: 'Error enviando correo (Certmail): ' + (cmJson?.error?.message || cmJson?.error || cmRes.status)
      }), { status: 500, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response(JSON.stringify({ message: 'Código enviado a su correo electrónico.', messageId: cmJson?.data?.id }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err?.message || "Error en el servidor" }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
};
