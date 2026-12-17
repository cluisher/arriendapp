import { getCertmailConfig } from '../../lib/certmail';

interface Env {
  DB?: any;
  arriendapp_db?: any;
  CERTMAIL_API_URL?: string;
  CERTMAIL_API_KEY?: string;
}

const getDb = (env: Env) => env.DB || env.arriendapp_db;

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function uploadPdfToCertmail(
  baseUrl: string,
  apiKey: string,
  base64Content: string,
  filename: string
): Promise<string> {
  const bytes = base64ToUint8Array(base64Content);
  const form = new FormData();
  form.append('file', new Blob([bytes as unknown as BlobPart], { type: 'application/pdf' }), filename);

  const res = await fetch(`${baseUrl}/v1/attachments`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form
  });

  const json: any = await res.json().catch(() => ({}));
  if (!res.ok || !json?.data?.id) {
    throw new Error(json?.error?.message || json?.error || `Error subiendo adjunto ${filename} (${res.status})`);
  }
  return json.data.id as string;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  try {
    const body: any = await context.request.json().catch(() => null);
    if (!body) {
      return new Response(JSON.stringify({ error: 'JSON inválido' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
    }

    const {
      toEmail,
      toName,
      subject,
      contract,
      property,
      tenantContact,
      landlordTenant,
      signUrl,
      amountText,
      contractPdfBase64,
      contractFilename,
      invoicePdfBase64,
      invoiceFilename,
      certmailApiUrl,
      certmailApiKey
    } = body;

    if (!toEmail || !contract?.id || !signUrl) {
      return new Response(JSON.stringify({ error: 'Faltan datos obligatorios (toEmail, contract, signUrl).' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const resolvedCfg = await getCertmailConfig(context.env);
    const baseUrl = String(certmailApiUrl || resolvedCfg.apiUrl).replace(/\/+$/, '');
    const apiKey = String(certmailApiKey || resolvedCfg.apiKey).trim();

    if (!apiKey) {
      return new Response(JSON.stringify({
        error: 'Falta la clave API de Correo Certificado (CERTMAIL_API_KEY). Configúrela en Cloudflare Pages o ingrésela en el modal.'
      }), { status: 400, headers: { 'Content-Type': 'application/json' } });
    }

    const db = getDb(context.env);
    const now = new Date().toISOString();

    if (db) {
      if (landlordTenant?.id) {
        await db.prepare(`
          INSERT INTO tenants (id, name, nitOrId, ownerId, createdAt, updatedAt)
          VALUES (?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET name = excluded.name, nitOrId = excluded.nitOrId, updatedAt = excluded.updatedAt
        `).bind(landlordTenant.id, landlordTenant.name || 'Prestador', landlordTenant.nitOrId || 'N/A', landlordTenant.ownerId || '', landlordTenant.createdAt || now, now).run();
      }
      if (property?.id) {
        await db.prepare(`
          INSERT INTO properties (id, tenantId, name, type, destination, address, unitNumber, occupantsCount, hasSharedServices, adminFeeEnabled, adminFeeAmount, status, createdAt, updatedAt)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET name = excluded.name, type = excluded.type, destination = excluded.destination, address = excluded.address, updatedAt = excluded.updatedAt
        `).bind(
          property.id, property.tenantId || contract.tenantId, property.name, property.type || 'Servicio Software',
          property.destination || 'Comercial', property.address || null, property.unitNumber || null,
          property.occupantsCount || 1, property.hasSharedServices ? 1 : 0, property.adminFeeEnabled ? 1 : 0,
          property.adminFeeAmount || null, property.status || 'Disponible', property.createdAt || now, now
        ).run();
      }
      if (tenantContact?.id) {
        await db.prepare(`
          INSERT INTO tenant_contacts (id, tenantId, fullName, docType, docNumber, phone, email, habeasDataAccepted, habeasDataTimestamp, createdAt, updatedAt)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET fullName = excluded.fullName, docType = excluded.docType, docNumber = excluded.docNumber, phone = excluded.phone, email = excluded.email, updatedAt = excluded.updatedAt
        `).bind(
          tenantContact.id, tenantContact.tenantId || contract.tenantId, tenantContact.fullName,
          tenantContact.docType || 'CC', tenantContact.docNumber || '', tenantContact.phone || '',
          tenantContact.email || toEmail, tenantContact.habeasDataAccepted ? 1 : 1,
          tenantContact.habeasDataTimestamp || now, tenantContact.createdAt || now, now
        ).run();
      }
      await db.prepare(`
        INSERT INTO contracts (id, tenantId, propertyId, tenantContactId, destination, startDate, durationMonths, monthlyRent, depositAmount, notes, status, clauses, signatureToken, signatureTokenExpires, signedAt, signedEvidence, terminationDetails, contractCategory, billingMode, serviceDescription, invoiceNumber, providerName, providerId, additionalSigners, certmailMessageId, certmailSentAt, certmailStatus, createdAt, updatedAt)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          status = excluded.status,
          monthlyRent = excluded.monthlyRent,
          durationMonths = excluded.durationMonths,
          contractCategory = excluded.contractCategory,
          billingMode = excluded.billingMode,
          serviceDescription = excluded.serviceDescription,
          invoiceNumber = excluded.invoiceNumber,
          providerName = excluded.providerName,
          providerId = excluded.providerId,
          additionalSigners = excluded.additionalSigners,
          updatedAt = excluded.updatedAt
      `).bind(
        contract.id, contract.tenantId, contract.propertyId, contract.tenantContactId,
        contract.destination || 'Comercial', contract.startDate, contract.durationMonths || 12,
        contract.monthlyRent || 0, contract.depositAmount || 0, contract.notes || null,
        contract.status || 'PendienteFirma', JSON.stringify(contract.clauses || []),
        contract.signatureToken || null, contract.signatureTokenExpires || null,
        contract.signedAt || null, contract.signedEvidence ? JSON.stringify(contract.signedEvidence) : null,
        contract.terminationDetails ? JSON.stringify(contract.terminationDetails) : null,
        contract.contractCategory || 'Arrendamiento', contract.billingMode || 'Mensual',
        contract.serviceDescription || null, contract.invoiceNumber || null,
        contract.providerName || null, contract.providerId || null,
        contract.additionalSigners ? JSON.stringify(contract.additionalSigners) : null,
        contract.certmailMessageId || null, contract.certmailSentAt || null, contract.certmailStatus || null,
        contract.createdAt || now, now
      ).run();
    }

    const attachmentIds: string[] = [];
    if (contractPdfBase64) {
      attachmentIds.push(await uploadPdfToCertmail(baseUrl, apiKey, contractPdfBase64, contractFilename || `Contrato_${contract.id}.pdf`));
    }
    if (invoicePdfBase64) {
      attachmentIds.push(await uploadPdfToCertmail(baseUrl, apiKey, invoicePdfBase64, invoiceFilename || `Factura_${contract.id}.pdf`));
    }

    const isSoftware = contract.contractCategory === 'ServicioSoftware' || property?.type === 'Servicio Software';
    const serviceLabel = property?.name || (isSoftware ? 'Servicio de Software' : 'Inmueble');
    const senderName = contract.providerName?.trim() || landlordTenant?.name || 'Arriendapp';
    const invoiceRef = contract.invoiceNumber || `CP-${String(contract.id).slice(-6).toUpperCase()}`;

    const bodyHtml = `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8"><title>${subject || 'Contrato y Comprobante de Pago Certificados'}</title></head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <div style="max-width:600px;margin:28px auto;background:#ffffff;border-radius:16px;border:1px solid #e2e8f0;overflow:hidden;box-shadow:0 10px 25px rgba(15,23,42,0.08);">
    <div style="background:#0f172a;padding:28px 32px;color:#ffffff;">
      <p style="margin:0 0 6px;font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#60a5fa;font-weight:700;">Correo Certificado · Evidencia Digital</p>
      <h1 style="margin:0;font-size:20px;font-weight:800;">${senderName}</h1>
      <p style="margin:6px 0 0;font-size:13px;color:#cbd5e1;">Remisión de Contrato de Servicio y Comprobante de Pago para Firma Electrónica</p>
    </div>
    <div style="padding:28px 32px;">
      <p style="margin:0 0 16px;font-size:15px;line-height:1.6;">
        Estimado(a) <strong>${toName || tenantContact?.fullName || 'Cliente'}</strong>,
      </p>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#334155;">
        Adjunto a este correo certificado encontrará el <strong>Contrato</strong> y el <strong>Comprobante de Pago / Cuenta de Cobro (${invoiceRef})</strong> correspondientes al servicio:
      </p>
      <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:12px;padding:16px 20px;margin-bottom:22px;">
        <p style="margin:0 0 6px;font-size:13px;"><strong>Concepto:</strong> ${serviceLabel}</p>
        <p style="margin:0 0 6px;font-size:13px;"><strong>Duración / Vigencia:</strong> ${contract.durationMonths} meses (Inicio: ${contract.startDate})</p>
        <p style="margin:0 0 6px;font-size:13px;"><strong>Valor:</strong> ${amountText || `$${Number(contract.monthlyRent || 0).toLocaleString('es-CO')} COP`}</p>
        <p style="margin:0;font-size:13px;"><strong>Medio de Pago:</strong> Nequi o Llave Bre-B al <strong>3204571811</strong></p>
      </div>
      <div style="text-align:center;margin:26px 0;">
        <a href="${signUrl}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:14px 28px;border-radius:10px;">
          Revisar y Firmar Contrato Electrónicamente
        </a>
      </div>
      <p style="margin:0 0 12px;font-size:12px;color:#64748b;line-height:1.5;">
        Si el botón no funciona, copie y pegue este enlace en su navegador:<br/>
        <a href="${signUrl}" style="color:#2563eb;word-break:break-all;">${signUrl}</a>
      </p>
      <div style="background:#eff6ff;border-left:4px solid #2563eb;padding:12px 14px;border-radius:6px;font-size:12px;color:#1e3a8a;">
        Este envío cuenta con trazabilidad certificada (registro de entrega, apertura y acuse de lectura con cadena de hashes verificable) y validez probatoria bajo la Ley 527 de 1999.
      </div>
    </div>
    <div style="padding:16px 32px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:11px;color:#64748b;text-align:center;">
      Enviado mediante Arriendapp &amp; Certmail · Colombia
    </div>
  </div>
</body>
</html>`;

    const msgRes = await fetch(`${baseUrl}/v1/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'Idempotency-Key': `arriendapp-${contract.id}-${Date.now()}`
      },
      body: JSON.stringify({
        subject: subject || `Contrato y Factura ${invoiceRef} - ${serviceLabel}`,
        body_html: bodyHtml,
        to: [{ email: String(toEmail).trim(), name: toName || tenantContact?.fullName || undefined }],
        attachment_ids: attachmentIds,
        tracking: true,
        require_read_confirmation: true,
        metadata: {
          contractId: contract.id,
          invoiceNumber: invoiceRef,
          source: 'arriendapp'
        }
      })
    });

    const msgJson: any = await msgRes.json().catch(() => ({}));
    if (!msgRes.ok) {
      return new Response(JSON.stringify({
        error: msgJson?.error?.message || msgJson?.error || `Error enviando por certmail (${msgRes.status})`,
        details: msgJson
      }), { status: msgRes.status, headers: { 'Content-Type': 'application/json' } });
    }

    const messageId = msgJson?.data?.id;
    const certStatus = msgJson?.data?.status || 'queued';

    if (db && messageId) {
      await db.prepare(`
        UPDATE contracts
        SET certmailMessageId = ?, certmailSentAt = ?, certmailStatus = ?, status = CASE WHEN status = 'Borrador' THEN 'PendienteFirma' ELSE status END, updatedAt = ?
        WHERE id = ?
      `).bind(messageId, now, certStatus, now, contract.id).run();
    }

    return new Response(JSON.stringify({
      success: true,
      messageId,
      status: certStatus,
      data: msgJson?.data
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err?.message || 'Error interno enviando correo certificado' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
};
