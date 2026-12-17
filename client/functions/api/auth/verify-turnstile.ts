interface Env {
  TURNSTILE_SECRET_KEY?: string;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  try {
    const { token } = await context.request.json() as { token: string };
    if (!token) {
      return new Response(JSON.stringify({ success: false, error: 'Token de verificación de Cloudflare requerido' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const secretKey = context.env.TURNSTILE_SECRET_KEY || '1x0000000000000000000000000000000AA';
    const clientIp = context.request.headers.get('CF-Connecting-IP') || '';

    const formData = new FormData();
    formData.append('secret', secretKey);
    formData.append('response', token);
    if (clientIp) {
      formData.append('remoteip', clientIp);
    }

    const verifyRes = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: formData
    });

    const outcome: any = await verifyRes.json();
    if (outcome.success) {
      return new Response(JSON.stringify({ success: true, timestamp: outcome.challenge_ts }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    } else {
      return new Response(JSON.stringify({ success: false, error: 'Validación de captcha no superada', codes: outcome['error-codes'] }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' }
      });
    }
  } catch (err: any) {
    return new Response(JSON.stringify({ success: false, error: err?.message || 'Error en el servidor' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
};
