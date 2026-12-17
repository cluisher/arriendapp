import { getCertmailConfig, type CertmailEnv } from '../../../lib/certmail';

export const onRequestGet: PagesFunction<CertmailEnv> = async (context) => {
  try {
    const messageId = String(context.params.messageId || '');
    const url = new URL(context.request.url);
    const resolvedCfg = await getCertmailConfig(context.env);
    const baseUrl = (url.searchParams.get('certmailApiUrl') || resolvedCfg.apiUrl).replace(/\/+$/, '');
    const apiKey = (context.request.headers.get('x-certmail-key') || resolvedCfg.apiKey).trim();

    if (!apiKey) {
      return new Response(JSON.stringify({ error: 'Falta CERTMAIL_API_KEY para consultar el estado.' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const res = await fetch(`${baseUrl}/v1/messages/${encodeURIComponent(messageId)}`, {
      headers: { Authorization: `Bearer ${apiKey}` }
    });
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      return new Response(JSON.stringify({ error: json?.error?.message || 'Error consultando certmail' }), {
        status: res.status,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    return new Response(JSON.stringify(json), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err?.message || 'Error consultando estado certificado' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
};
