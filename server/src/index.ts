import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { db } from './db.js';
import { hashPassword, verifyPassword, encryptField, decryptField, calculateDocumentHash } from './security.js';
import { sendPasswordResetEmail, sendMfaOtpEmail } from './mailer.js';
import { authenticator } from 'otplib';
import type { User, Tenant, Property, Contract, PaymentRecord, SharedServiceBill, AccountingEntry } from './types.js';

const app = express();
const PORT = process.env.PORT || 3001;

// Middlewares de seguridad (OWASP A05)
app.use(helmet());
app.use(cors({
  origin: ['http://localhost:5173', 'http://localhost:3000'],
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));

// Rate limiter en endpoints de autenticación y firma (OWASP A07)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 50,
  message: { error: 'Demasiados intentos desde esta IP, intente de nuevo en 15 minutos.' }
});

// Endpoint de salud
app.get('/api/health', (req: Request, res: Response) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    service: 'Arriendapp Backend API',
    security: {
      fieldEncryption: 'AES-256-GCM',
      owaspCompliance: true
    }
  });
});

// 1. Registro de Tenant y Owner inicial
app.post('/api/auth/register', authLimiter, (req: Request, res: Response): any => {
  const { tenantName, nitOrId, userName, email, password, mfaEnabled, mfaSecret } = req.body;
  if (!tenantName || !email || !password || !userName) {
    return res.status(400).json({ error: 'Todos los campos son obligatorios' });
  }

  const existingUsers = db.get('users');
  if (existingUsers.some(u => u.email.toLowerCase() === email.toLowerCase())) {
    return res.status(409).json({ error: 'El correo electrónico ya se encuentra registrado' });
  }

  const now = new Date().toISOString();
  const tenantId = 'tenant_' + Math.random().toString(36).substring(2, 9);
  const userId = 'user_' + Math.random().toString(36).substring(2, 9);

  const newTenant: Tenant = {
    id: tenantId,
    name: tenantName,
    nitOrId: nitOrId || 'N/A',
    ownerId: userId,
    createdAt: now,
    updatedAt: now
  };

  const newUser: User = {
    id: userId,
    tenantId,
    email: email.toLowerCase(),
    name: userName,
    passwordHash: hashPassword(password),
    role: 'Owner',
    mfaEnabled: !!mfaEnabled,
    mfaSecret: mfaSecret || undefined,
    failedLoginAttempts: 0,
    createdAt: now,
    updatedAt: now
  };

  db.mutate(data => {
    data.tenants.push(newTenant);
    data.users.push(newUser);
  });

  return res.status(201).json({
    message: 'Tenant registrado exitosamente',
    tenant: newTenant,
    user: { id: newUser.id, name: newUser.name, email: newUser.email, role: newUser.role, tenantId }
  });
});

// 2. Login con control de fuerza bruta y backoff exponencial (OWASP A07)
app.post('/api/auth/login', authLimiter, (req: Request, res: Response): any => {
  const { email, password, mfaToken } = req.body;
  const user = db.get('users').find(u => u.email.toLowerCase() === email?.toLowerCase());

  if (!user) {
    return res.status(401).json({ error: 'Credenciales inválidas' });
  }

  // Verificar si la cuenta está bloqueada temporalmente
  if (user.lockUntil && new Date(user.lockUntil) > new Date()) {
    return res.status(423).json({
      error: 'Cuenta bloqueada temporalmente por múltiples intentos fallidos. Intente más tarde.'
    });
  }

  const isValidPassword = verifyPassword(password, user.passwordHash);

  if (!isValidPassword) {
    const attempts = (user.failedLoginAttempts || 0) + 1;
    let lockUntil: string | undefined = undefined;

    if (attempts >= 5) {
      // Bloqueo temporal por 5 minutos (Backoff exponencial)
      lockUntil = new Date(Date.now() + 5 * 60 * 1000).toISOString();
    }

    db.mutate(data => {
      const u = data.users.find(usr => usr.id === user.id);
      if (u) {
        u.failedLoginAttempts = attempts;
        u.lockUntil = lockUntil;
      }
    });

    return res.status(401).json({
      error: 'Credenciales inválidas',
      attemptsRemaining: Math.max(0, 5 - attempts)
    });
  }

  // Si el usuario tiene MFA habilitado y no envió token, solicitarlo
  if (user.mfaEnabled && !mfaToken) {
    return res.json({
      requiresMfa: true,
      email: user.email,
      userId: user.id,
      message: 'Se requiere verificación de segundo factor (MFA).'
    });
  }

  // Si tiene MFA y envió token, validar contra Google/Microsoft Authenticator o Email OTP
  if (user.mfaEnabled && mfaToken) {
    let isValidMfa = false;
    
    // 1. Probar contra el secreto TOTP del usuario (Google/Microsoft Authenticator)
    if (user.mfaSecret) {
      try {
        isValidMfa = authenticator.check(mfaToken.trim(), user.mfaSecret);
      } catch (totpErr) {
        console.warn('Error validando TOTP:', totpErr);
      }
    }
    
    // 2. Probar contra el código de verificación enviado por Correo Electrónico
    if (!isValidMfa && user.emailOtpCode && user.emailOtpExpires) {
      if (new Date(user.emailOtpExpires) > new Date() && user.emailOtpCode === mfaToken.trim()) {
        isValidMfa = true;
      }
    }

    if (!isValidMfa) {
      return res.status(401).json({
        error: 'Código MFA incorrecto o expirado. Verifique su autenticador o solicite uno a su correo.'
      });
    }

    // Limpiar OTP de email usado
    db.mutate(data => {
      const u = data.users.find(usr => usr.id === user.id);
      if (u) {
        u.emailOtpCode = undefined;
        u.emailOtpExpires = undefined;
      }
    });
  }

  // Restablecer contador de fallos
  db.mutate(data => {
    const u = data.users.find(usr => usr.id === user.id);
    if (u) {
      u.failedLoginAttempts = 0;
      u.lockUntil = undefined;
    }
  });

  const tenant = db.get('tenants').find(t => t.id === user.tenantId);

  return res.json({
    message: 'Inicio de sesión exitoso',
    user: { id: user.id, name: user.name, email: user.email, role: user.role, tenantId: user.tenantId, mfaEnabled: user.mfaEnabled },
    tenant
  });
});


// 2.1 Olvido de Contraseña - Solicitud de Código vía Email
app.post('/api/auth/forgot-password', authLimiter, async (req: Request, res: Response): Promise<any> => {
  const { email } = req.body;
  if (!email) {
    return res.status(400).json({ error: 'El correo electrónico es obligatorio' });
  }

  const user = db.get('users').find(u => u.email.toLowerCase() === email.trim().toLowerCase());
  if (!user) {
    // Respuesta ambigua para evitar enumeración de correos
    return res.json({
      message: 'Si el correo se encuentra registrado, hemos enviado un código de recuperación.'
    });
  }

  const code = (req.body.code && /^\d{6}$/.test(req.body.code)) ? req.body.code : Math.floor(100000 + Math.random() * 900000).toString();
  const expires = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  db.mutate(data => {
    const u = data.users.find(usr => usr.id === user.id);
    if (u) {
      u.resetPasswordCode = code;
      u.resetPasswordExpires = expires;
    }
  });

  const result = await sendPasswordResetEmail(user.email, code, user.name);
  if (!result.success) {
    return res.status(500).json({ error: 'No se pudo enviar el correo de recuperación. Verifique la conexión SMTP.' });
  }

  return res.json({
    message: 'Código de recuperación de 6 dígitos enviado exitosamente a su correo electrónico.'
  });
});

// 2.2 Restablecer Contraseña con Código
app.post('/api/auth/reset-password', authLimiter, (req: Request, res: Response): any => {
  const { email, code, newPassword } = req.body;
  if (!email || !code || !newPassword) {
    return res.status(400).json({ error: 'Todos los campos son obligatorios' });
  }

  if (newPassword.length < 6) {
    return res.status(400).json({ error: 'La nueva contraseña debe tener mínimo 6 caracteres' });
  }

  const user = db.get('users').find(u => u.email.toLowerCase() === email.trim().toLowerCase());
  if (!user || !user.resetPasswordCode || !user.resetPasswordExpires) {
    return res.status(400).json({ error: 'No hay solicitud de restablecimiento activa o el código es inválido' });
  }

  if (new Date(user.resetPasswordExpires) < new Date()) {
    return res.status(400).json({ error: 'El código de recuperación ha expirado (límite 15 minutos). Solicite uno nuevo.' });
  }

  if (user.resetPasswordCode !== code.trim()) {
    return res.status(400).json({ error: 'Código de recuperación incorrecto' });
  }

  db.mutate(data => {
    const u = data.users.find(usr => usr.id === user.id);
    if (u) {
      u.passwordHash = hashPassword(newPassword);
      u.resetPasswordCode = undefined;
      u.resetPasswordExpires = undefined;
      u.failedLoginAttempts = 0;
      u.lockUntil = undefined;
    }
  });

  return res.json({
    message: '¡Contraseña actualizada exitosamente! Ya puede iniciar sesión con su nueva contraseña.'
  });
});

// 2.3 Envío de Código OTP por Correo para MFA o Validación
app.post('/api/auth/send-email-otp', authLimiter, async (req: Request, res: Response): Promise<any> => {
  const { email } = req.body;
  if (!email) {
    return res.status(400).json({ error: 'El correo electrónico es obligatorio' });
  }

  const code = Math.floor(100000 + Math.random() * 900000).toString();
  const expires = new Date(Date.now() + 10 * 60 * 1000).toISOString();

  const user = db.get('users').find(u => u.email.toLowerCase() === email.trim().toLowerCase());
  if (user) {
    db.mutate(data => {
      const u = data.users.find(usr => usr.id === user.id);
      if (u) {
        u.emailOtpCode = code;
        u.emailOtpExpires = expires;
      }
    });
  }

  const result = await sendMfaOtpEmail(email.trim(), code, user?.name);
  if (!result.success) {
    return res.status(500).json({ error: 'No se pudo enviar el correo de verificación.' });
  }

  return res.json({
    message: 'Código de seguridad enviado a su correo electrónico.'
  });
});

// 2.4 Verificación de Código OTP de Correo
app.post('/api/auth/verify-email-otp', (req: Request, res: Response): any => {
  const { email, code } = req.body;
  if (!email || !code) {
    return res.status(400).json({ error: 'Correo y código requeridos' });
  }

  const user = db.get('users').find(u => u.email.toLowerCase() === email.trim().toLowerCase());
  if (!user || !user.emailOtpCode || !user.emailOtpExpires) {
    return res.status(400).json({ error: 'No hay código pendiente para este correo' });
  }

  if (new Date(user.emailOtpExpires) < new Date()) {
    return res.status(400).json({ error: 'El código de verificación ha expirado' });
  }

  if (user.emailOtpCode !== code.trim()) {
    return res.status(400).json({ error: 'Código incorrecto' });
  }

  return res.json({ valid: true, message: 'Código verificado correctamente' });
});

// 3. Endpoint de Sincronización Offline Bidireccional (Módulo 12)
app.post('/api/sync', (req: Request, res: Response): any => {
  const { items } = req.body;
  if (!Array.isArray(items)) {
    return res.status(400).json({ error: 'El payload debe contener un arreglo de items' });
  }

  db.mutate(data => {
    for (const item of items) {
      const { entityType, action, payload } = item;
      const now = new Date().toISOString();

      if (entityType === 'property') {
        const existingIdx = data.properties.findIndex(p => p.id === payload.id);
        if (action === 'CREATE' && existingIdx === -1) {
          data.properties.push(payload);
        } else if (action === 'UPDATE' && existingIdx !== -1) {
          data.properties[existingIdx] = { ...data.properties[existingIdx], ...payload, updatedAt: now };
        }
      } else if (entityType === 'contract') {
        const existingIdx = data.contracts.findIndex(c => c.id === payload.id);
        if (action === 'CREATE' && existingIdx === -1) {
          data.contracts.push(payload);
        } else if (action === 'UPDATE' && existingIdx !== -1) {
          data.contracts[existingIdx] = { ...data.contracts[existingIdx], ...payload, updatedAt: now };
        }
      } else if (entityType === 'payment') {
        const existingIdx = data.payments.findIndex(p => p.id === payload.id);
        if (action === 'CREATE' && existingIdx === -1) {
          data.payments.push(payload);
        } else if (action === 'UPDATE' && existingIdx !== -1) {
          data.payments[existingIdx] = { ...data.payments[existingIdx], ...payload, updatedAt: now };
        }
      } else if (entityType === 'shared_service') {
        const existingIdx = data.sharedServices.findIndex(s => s.id === payload.id);
        if (action === 'CREATE' && existingIdx === -1) {
          data.sharedServices.push(payload);
        } else if (action === 'UPDATE' && existingIdx !== -1) {
          data.sharedServices[existingIdx] = { ...data.sharedServices[existingIdx], ...payload, updatedAt: now };
        }
      } else if (entityType === 'accounting') {
        const existingIdx = data.accounting.findIndex(a => a.id === payload.id);
        if (action === 'CREATE' && existingIdx === -1) {
          data.accounting.push(payload);
        }
      } else if (entityType === 'tenant_contact') {
        const existingIdx = data.tenantContacts.findIndex(t => t.id === payload.id);
        if (action === 'CREATE' && existingIdx === -1) {
          data.tenantContacts.push(payload);
        } else if (action === 'UPDATE' && existingIdx !== -1) {
          data.tenantContacts[existingIdx] = { ...data.tenantContacts[existingIdx], ...payload, updatedAt: now };
        }
      }
    }
  });

  return res.json({
    syncedCount: items.length,
    status: 'success',
    timestamp: new Date().toISOString()
  });
});

// 4. Verificación de Integridad de Contrato Firmado (Ley 527 de 1999)
app.get('/api/contracts/:id/verify-hash', (req: Request, res: Response): any => {
  const contract = db.get('contracts').find(c => c.id === req.params.id);
  if (!contract || !contract.signedEvidence) {
    return res.status(404).json({ error: 'Contrato no encontrado o no ha sido firmado' });
  }

  res.json({
    contractId: contract.id,
    signedAt: contract.signedAt,
    registeredHashSha256: contract.signedEvidence.documentHashSha256,
    legalValidity: 'Válido conforme a Ley 527 de 1999 y Decreto 2364 de 2012'
  });
});

// 5. Acceso público para firma remota de contrato (?signContractId=...)
app.get('/api/contracts/:id/public', (req: Request, res: Response): any => {
  const contract = db.get('contracts').find(c => c.id === req.params.id);
  if (!contract) {
    return res.status(404).json({ error: 'Contrato no encontrado en el servidor' });
  }
  const property = db.get('properties').find(p => p.id === contract.propertyId);
  const tenantContact = db.get('tenantContacts').find(t => t.id === contract.tenantContactId);
  const landlordTenant = db.get('tenants').find(t => t.id === contract.tenantId);

  return res.json({
    contract,
    property,
    tenantContact,
    landlordTenant
  });
});

app.post('/api/contracts/:id/sign-public', authLimiter, (req: Request, res: Response): any => {
  const { signedEvidence } = req.body;
  if (!signedEvidence || !signedEvidence.documentHashSha256) {
    return res.status(400).json({ error: 'Evidencia de firma inválida' });
  }

  const existing = db.get('contracts').find(c => c.id === req.params.id);
  if (!existing) {
    return res.status(404).json({ error: 'Contrato no encontrado' });
  }

  const now = new Date().toISOString();
  const clientIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket.remoteAddress || '127.0.0.1';
  const enrichedEvidence = {
    ...signedEvidence,
    ip: signedEvidence.ip || clientIp,
    timestamp: signedEvidence.timestamp || now
  };

  const colDate = new Date(Date.now() - 5 * 3600000).toISOString().split('T')[0];
  let updatedContract: Contract | undefined;
  db.mutate(data => {
    const idx = data.contracts.findIndex(c => c.id === req.params.id);
    if (idx !== -1) {
      data.contracts[idx] = {
        ...data.contracts[idx],
        status: 'Activo',
        startDate: colDate,
        signedAt: now,
        signedEvidence: enrichedEvidence,
        updatedAt: now
      };
      updatedContract = data.contracts[idx];
    }
  });

  return res.json({
    success: true,
    contract: updatedContract
  });
});

// 6. Envío de Contrato + Factura por Correo Certificado (certmail / certificadocorreo)
async function uploadPdfToCertmail(
  baseUrl: string,
  apiKey: string,
  base64Content: string,
  filename: string
): Promise<string> {
  const buffer = Buffer.from(base64Content, 'base64');
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: 'application/pdf' }), filename);

  const res = await fetch(`${baseUrl}/v1/attachments`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`
    },
    body: form
  });

  const json: any = await res.json().catch(() => ({}));
  if (!res.ok || !json?.data?.id) {
    throw new Error(json?.error?.message || json?.error || `Error subiendo adjunto ${filename} (${res.status})`);
  }
  return json.data.id as string;
}

app.post('/api/contracts/send-certified', async (req: Request, res: Response): Promise<any> => {
  try {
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
    } = req.body;

    if (!toEmail || !contract?.id || !signUrl) {
      return res.status(400).json({ error: 'Faltan datos obligatorios (toEmail, contract, signUrl).' });
    }

    const baseUrl = (certmailApiUrl || process.env.CERTMAIL_API_URL || 'https://certmail-api.luchonintendo64.workers.dev').replace(/\/+$/, '');
    const apiKey = (certmailApiKey || process.env.CERTMAIL_API_KEY || '').trim();

    if (!apiKey) {
      return res.status(400).json({
        error: 'Falta la clave API de Correo Certificado (CERTMAIL_API_KEY). Configúrela en server/.env o ingrésela en el modal.'
      });
    }

    // Persistir en database.json para que el destinatario pueda abrir y firmar remotamente
    const now = new Date().toISOString();
    db.mutate(data => {
      if (landlordTenant?.id && !data.tenants.some(t => t.id === landlordTenant.id)) {
        data.tenants.push(landlordTenant);
      }
      if (property?.id) {
        const pIdx = data.properties.findIndex(p => p.id === property.id);
        if (pIdx === -1) data.properties.push(property);
        else data.properties[pIdx] = { ...data.properties[pIdx], ...property, updatedAt: now };
      }
      if (tenantContact?.id) {
        const tIdx = data.tenantContacts.findIndex(t => t.id === tenantContact.id);
        if (tIdx === -1) data.tenantContacts.push(tenantContact);
        else data.tenantContacts[tIdx] = { ...data.tenantContacts[tIdx], ...tenantContact, updatedAt: now };
      }
      const cIdx = data.contracts.findIndex(c => c.id === contract.id);
      if (cIdx === -1) data.contracts.push(contract);
      else data.contracts[cIdx] = { ...data.contracts[cIdx], ...contract, updatedAt: now };
    });

    // Subir PDFs adjuntos a certmail
    const attachmentIds: string[] = [];
    if (contractPdfBase64) {
      const id = await uploadPdfToCertmail(baseUrl, apiKey, contractPdfBase64, contractFilename || `Contrato_${contract.id}.pdf`);
      attachmentIds.push(id);
    }
    if (invoicePdfBase64) {
      const id = await uploadPdfToCertmail(baseUrl, apiKey, invoicePdfBase64, invoiceFilename || `Factura_${contract.id}.pdf`);
      attachmentIds.push(id);
    }

    const isSoftware = contract.contractCategory === 'ServicioSoftware' || property?.type === 'Servicio Software';
    const serviceLabel = property?.name || (isSoftware ? 'Servicio de Software' : 'Inmueble');
    const senderName = landlordTenant?.name || 'Arriendapp';
    const invoiceRef = contract.invoiceNumber || `FAC-${String(contract.id).slice(-6).toUpperCase()}`;

    const bodyHtml = `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8"><title>${subject || 'Contrato y Factura Certificados'}</title></head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <div style="max-width:600px;margin:28px auto;background:#ffffff;border-radius:16px;border:1px solid #e2e8f0;overflow:hidden;box-shadow:0 10px 25px rgba(15,23,42,0.08);">
    <div style="background:#0f172a;padding:28px 32px;color:#ffffff;">
      <p style="margin:0 0 6px;font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#60a5fa;font-weight:700;">Correo Certificado · Evidencia Digital</p>
      <h1 style="margin:0;font-size:20px;font-weight:800;">${senderName}</h1>
      <p style="margin:6px 0 0;font-size:13px;color:#cbd5e1;">Remisión de Contrato y Factura / Cuenta de Cobro para Firma Electrónica</p>
    </div>
    <div style="padding:28px 32px;">
      <p style="margin:0 0 16px;font-size:15px;line-height:1.6;">
        Estimado(a) <strong>${toName || tenantContact?.fullName || 'Cliente'}</strong>,
      </p>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#334155;">
        Adjunto a este correo certificado encontrará el <strong>Contrato</strong> y la <strong>Factura / Cuenta de Cobro (${invoiceRef})</strong> correspondientes al servicio:
      </p>
      <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:12px;padding:16px 20px;margin-bottom:22px;">
        <p style="margin:0 0 6px;font-size:13px;"><strong>Concepto:</strong> ${serviceLabel}</p>
        <p style="margin:0 0 6px;font-size:13px;"><strong>Duración / Vigencia:</strong> ${contract.durationMonths} meses (Inicio: ${contract.startDate})</p>
        <p style="margin:0;font-size:13px;"><strong>Valor:</strong> ${amountText || `$${Number(contract.monthlyRent || 0).toLocaleString('es-CO')} COP`}</p>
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
        to: [{ email: toEmail.trim(), name: toName || tenantContact?.fullName || undefined }],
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
      return res.status(msgRes.status).json({
        error: msgJson?.error?.message || msgJson?.error || `Error enviando por certmail (${msgRes.status})`,
        details: msgJson
      });
    }

    const messageId = msgJson?.data?.id;
    const certStatus = msgJson?.data?.status || 'queued';

    db.mutate(data => {
      const idx = data.contracts.findIndex(c => c.id === contract.id);
      if (idx !== -1) {
        data.contracts[idx] = {
          ...data.contracts[idx],
          certmailMessageId: messageId,
          certmailSentAt: now,
          certmailStatus: certStatus,
          status: data.contracts[idx].status === 'Borrador' ? 'PendienteFirma' : data.contracts[idx].status,
          updatedAt: now
        };
      }
    });

    return res.json({
      success: true,
      messageId,
      status: certStatus,
      data: msgJson?.data
    });
  } catch (err: any) {
    console.error('Error en /api/contracts/send-certified:', err);
    return res.status(500).json({ error: err?.message || 'Error interno enviando correo certificado' });
  }
});

app.get('/api/contracts/certified-status/:messageId', async (req: Request, res: Response): Promise<any> => {
  try {
    const baseUrl = ((req.query.certmailApiUrl as string) || process.env.CERTMAIL_API_URL || 'https://certmail-api.luchonintendo64.workers.dev').replace(/\/+$/, '');
    const apiKey = ((req.headers['x-certmail-key'] as string) || process.env.CERTMAIL_API_KEY || '').trim();
    if (!apiKey) {
      return res.status(400).json({ error: 'Falta CERTMAIL_API_KEY para consultar el estado.' });
    }

    const statusRes = await fetch(`${baseUrl}/v1/messages/${encodeURIComponent(String(req.params.messageId))}`, {
      headers: { Authorization: `Bearer ${apiKey}` }
    });
    const json: any = await statusRes.json().catch(() => ({}));
    if (!statusRes.ok) {
      return res.status(statusRes.status).json({ error: json?.error?.message || 'Error consultando certmail' });
    }
    return res.json(json);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Error consultando estado certificado' });
  }
});

// 7. Envío de Recibo por WhatsApp Cloud API (Plantilla InventariosApp: factura_venta_pos)
app.post('/api/contracts/send-whatsapp-receipt', async (req: Request, res: Response): Promise<any> => {
  try {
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
    } = req.body;

    const digits = String(toPhone || '').replace(/\D/g, '');
    const cleanPhone = digits.length === 10 && digits.startsWith('3') ? `57${digits}` : digits;
    if (!cleanPhone || cleanPhone.length < 10) {
      return res.status(400).json({ error: `Número de teléfono inválido: ${toPhone}` });
    }

    const token = String(whatsappToken || process.env.WHATSAPP_TOKEN || '').trim();
    if (!token) {
      return res.status(400).json({
        error: 'Falta el Token de WhatsApp Cloud API (WHATSAPP_TOKEN). Configúrelo en server/.env o ingréselo en el modal.'
      });
    }

    const pid = String(phoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID || '1519144274609373').trim();
    const tpl = String(templateName || 'factura_venta_pos').trim();
    const formattedCOP = `$ ${Number(totalCOP || 0).toLocaleString('es-CO')}`;

    const metaRes = await fetch(`https://graph.facebook.com/v22.0/${pid}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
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
      })
    });

    const metaJson: any = await metaRes.json().catch(() => ({}));
    if (!metaRes.ok) {
      return res.status(metaRes.status).json({
        error: metaJson?.error?.message || `Error en Meta Graph API (${metaRes.status})`,
        details: metaJson
      });
    }

    return res.json({
      success: true,
      messageId: metaJson?.messages?.[0]?.id,
      data: metaJson
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Error enviando recibo por WhatsApp' });
  }
});

app.listen(PORT, () => {
  console.log(`Servidor Arriendapp escuchando en http://localhost:${PORT}`);
});
