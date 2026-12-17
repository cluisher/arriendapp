interface Env {
  WHATSAPP_TOKEN?: string;
  WHATSAPP_PHONE_NUMBER_ID?: string;
}

function normalizePhone(phone: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('57') && digits.length === 12) return digits;
  if (digits.length === 10 && digits.startsWith('3')) return `57${digits}`;
  return digits;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  try {
    const body: any = await context.request.json().catch(() => null);
    if (!body) {
      return new Response(JSON.stringify({ error: 'JSON inválido' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
    }

    const {
      toPhone,
      customerName,
      storeName,
      invoiceNumber,
      totalCOP,
      invoiceUrl,
      templateName,
      phoneNumberId,
      whatsappToken
    } = body;

    const cleanPhone = normalizePhone(toPhone);
    if (!cleanPhone || cleanPhone.length < 10) {
      return new Response(JSON.stringify({ error: `Número de teléfono inválido: ${toPhone}` }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const token = String(whatsappToken || context.env.WHATSAPP_TOKEN || '').trim();
    if (!token) {
      return new Response(JSON.stringify({
        error: 'Falta el Token de WhatsApp Cloud API (WHATSAPP_TOKEN). Configúrelo en Cloudflare Pages o ingréselo en el modal.'
      }), { status: 400, headers: { 'Content-Type': 'application/json' } });
    }

    const pid = String(phoneNumberId || context.env.WHATSAPP_PHONE_NUMBER_ID || '1519144274609373').trim();
    const tpl = String(templateName || 'factura_venta_pos').trim();
    const formattedCOP = `$ ${Number(totalCOP || 0).toLocaleString('es-CO')}`;

    const graphPayload = {
      messaging_product: 'whatsapp',
      to: cleanPhone,
      type: 'template',
      template: {
        name: tpl,
        language: { code: 'es' },
        components: [
          {
            type: 'body',
            parameters: [
              { type: 'text', text: customerName || 'Cliente' },
              { type: 'text', text: storeName || 'Arriendapp / HernanBern' },
              { type: 'text', text: invoiceNumber || 'FAC-001' },
              { type: 'text', text: formattedCOP },
              { type: 'text', text: invoiceUrl || '' }
            ]
          }
        ]
      }
    };

    const metaRes = await fetch(`https://graph.facebook.com/v22.0/${pid}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(graphPayload)
    });

    const metaJson: any = await metaRes.json().catch(() => ({}));
    if (!metaRes.ok) {
      return new Response(JSON.stringify({
        error: metaJson?.error?.message || `Error en Meta Graph API (${metaRes.status})`,
        details: metaJson
      }), { status: metaRes.status, headers: { 'Content-Type': 'application/json' } });
    }

    return new Response(JSON.stringify({
      success: true,
      messageId: metaJson?.messages?.[0]?.id,
      data: metaJson
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err?.message || 'Error enviando recibo por WhatsApp' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
};
