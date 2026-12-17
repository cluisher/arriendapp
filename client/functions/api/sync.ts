// Cloudflare Pages Function: /api/sync
// Soporte de sincronización bidireccional (Push / Pull) con Cloudflare D1

interface Env {
  DB?: any;
  arriendapp_db?: any;
  SYNC_SECRET?: string;
}

// ── Seguridad: valida token de sincronización por tenantId en D1 ──
async function validateSyncToken(db: any, token: string | null | undefined, tenantId: string | null | undefined): Promise<boolean> {
  if (!token || !tenantId) return false;
  // El token debe existir en la tabla users para ese tenantId
  try {
    const row = await db.prepare('SELECT id FROM users WHERE syncToken = ? AND tenantId = ? LIMIT 1')
      .bind(token, tenantId).first();
    return !!row;
  } catch {
    return false;
  }
}

const getDb = (env: Env) => {
  return env.DB || env.arriendapp_db;
};

// GET /api/sync?tenantId=... o /api/sync?email=...
// Descarga el portafolio completo para poblar el navegador local en inicios de sesión nuevos
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const db = getDb(context.env);
  if (!db) {
    return new Response(JSON.stringify({ error: 'Base de datos D1 no configurada en este entorno' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  // ── Auth: requerir syncToken para acceder a datos ──
  const authHeader = context.request.headers.get('Authorization') || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

  const url = new URL(context.request.url);
  const emailParam = url.searchParams.get('email')?.trim().toLowerCase();
  let tenantIdParam = url.searchParams.get('tenantId')?.trim();

  try {
    let userRow: any = null;
    if (emailParam) {
      const userRes = await db.prepare('SELECT * FROM users WHERE LOWER(email) = ?').bind(emailParam).first();
      if (userRes) {
        userRow = userRes;
        if (!tenantIdParam) {
          tenantIdParam = userRes.tenantId;
        }
      }
    }

    if (!tenantIdParam && !userRow) {
      return new Response(JSON.stringify({ error: 'Debe especificar tenantId o email para sincronizar' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // ── Validar token de sincronización ──
    const isAuthorized = await validateSyncToken(db, bearerToken, tenantIdParam);
    if (!isAuthorized) {
      return new Response(JSON.stringify({ error: 'No autorizado. Token de sincronización requerido.' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Consultar todos los datos asociados al tenantId
    const [
      tenantRes,
      usersRes,
      propertiesRes,
      contactsRes,
      contractsRes,
      paymentsRes,
      servicesRes,
      accountingRes
    ] = await Promise.all([
      db.prepare('SELECT * FROM tenants WHERE id = ?').bind(tenantIdParam).first(),
      db.prepare('SELECT * FROM users WHERE tenantId = ?').bind(tenantIdParam).all(),
      db.prepare('SELECT * FROM properties WHERE tenantId = ?').bind(tenantIdParam).all(),
      db.prepare('SELECT * FROM tenant_contacts WHERE tenantId = ?').bind(tenantIdParam).all(),
      db.prepare('SELECT * FROM contracts WHERE tenantId = ?').bind(tenantIdParam).all(),
      db.prepare('SELECT * FROM payments WHERE tenantId = ?').bind(tenantIdParam).all(),
      db.prepare('SELECT * FROM shared_services WHERE tenantId = ?').bind(tenantIdParam).all(),
      db.prepare('SELECT * FROM accounting WHERE tenantId = ?').bind(tenantIdParam).all()
    ]);

    // Parsear campos JSON en contratos, pagos y servicios
    const contracts = (contractsRes.results || []).map((c: any) => ({
      ...c,
      clauses: c.clauses ? safeJsonParse(c.clauses, []) : [],
      additionalSigners: c.additionalSigners ? safeJsonParse(c.additionalSigners, []) : undefined,
      signedEvidence: c.signedEvidence ? safeJsonParse(c.signedEvidence, undefined) : undefined,
      terminationDetails: c.terminationDetails ? safeJsonParse(c.terminationDetails, undefined) : undefined
    }));

    const payments = (paymentsRes.results || []).map((p: any) => ({
      ...p,
      installments: p.installments ? safeJsonParse(p.installments, []) : []
    }));

    const sharedServices = (servicesRes.results || []).map((s: any) => ({
      ...s,
      details: s.details ? safeJsonParse(s.details, {}) : {},
      isPaid: Boolean(s.isPaid)
    }));

    const properties = (propertiesRes.results || []).map((prop: any) => ({
      ...prop,
      hasSharedServices: Boolean(prop.hasSharedServices),
      adminFeeEnabled: Boolean(prop.adminFeeEnabled)
    }));

    const users = (usersRes.results || []).map((u: any) => ({
      ...u,
      mfaEnabled: Boolean(u.mfaEnabled),
      habeasDataAccepted: Boolean(u.habeasDataAccepted)
    }));

    const tenantContacts = (contactsRes.results || []).map((tc: any) => ({
      ...tc,
      habeasDataAccepted: Boolean(tc.habeasDataAccepted)
    }));

    return new Response(JSON.stringify({
      ok: true,
      data: {
        tenant: tenantRes || null,
        users,
        user: userRow || users[0] || null,
        properties,
        tenantContacts,
        contracts,
        payments,
        sharedServices,
        accounting: accountingRes.results || []
      },
      timestamp: new Date().toISOString()
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err: any) {
    console.error('Error en GET /api/sync:', err);
    return new Response(JSON.stringify({ error: err?.message || 'Error al obtener datos sincronizados' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
};

// POST /api/sync
// Recibe mutaciones o copia completa desde el cliente para guardar en Cloudflare D1
export const onRequestPost: PagesFunction<Env> = async (context) => {
  const db = getDb(context.env);
  if (!db) {
    return new Response(JSON.stringify({ error: 'Base de datos D1 no configurada en este entorno' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  try {
    const body = await context.request.json() as any;
    let processedCount = 0;

    // ── Validar token de sincronización en POST ──
    const postAuthHeader = context.request.headers.get('Authorization') || '';
    const postToken = postAuthHeader.startsWith('Bearer ') ? postAuthHeader.slice(7) : (body.syncToken || null);
    const postTenantId = body.tenantId || (body.data?.tenants?.[0]?.id) || (body.items?.[0]?.tenantId) || null;
    const postAuthorized = await validateSyncToken(db, postToken, postTenantId);
    if (!postAuthorized) {
      return new Response(JSON.stringify({ error: 'No autorizado. Token de sincronización requerido.' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // 1. Sincronización Completa / Batch
    if (body.fullSync && body.data) {
      const { tenants, users, properties, tenantContacts, contracts, payments, sharedServices, accounting } = body.data;

      if (Array.isArray(tenants)) {
        for (const t of tenants) {
          if (!t.id) continue;
          await upsertTenant(db, t);
          processedCount++;
        }
      }

      if (Array.isArray(users)) {
        for (const u of users) {
          if (!u.id) continue;
          await upsertUser(db, u);
          processedCount++;
        }
      }

      if (Array.isArray(properties)) {
        for (const p of properties) {
          if (!p.id) continue;
          await upsertProperty(db, p);
          processedCount++;
        }
      }

      if (Array.isArray(tenantContacts)) {
        for (const tc of tenantContacts) {
          if (!tc.id) continue;
          await upsertTenantContact(db, tc);
          processedCount++;
        }
      }

      if (Array.isArray(contracts)) {
        for (const c of contracts) {
          if (!c.id) continue;
          await upsertContract(db, c);
          processedCount++;
        }
      }

      if (Array.isArray(payments)) {
        for (const p of payments) {
          if (!p.id) continue;
          await upsertPayment(db, p);
          processedCount++;
        }
      }

      if (Array.isArray(sharedServices)) {
        for (const s of sharedServices) {
          if (!s.id) continue;
          await upsertSharedService(db, s);
          processedCount++;
        }
      }

      if (Array.isArray(accounting)) {
        for (const a of accounting) {
          if (!a.id) continue;
          await upsertAccounting(db, a);
          processedCount++;
        }
      }
    }

    // 2. Procesamiento de cola de cambios (syncQueue items)
    if (Array.isArray(body.items)) {
      for (const item of body.items) {
        const rawEntity = item.entityType || item.entity || '';
        const rawAction = (item.action || item.operation || 'CREATE').toUpperCase();
        const payload = item.payload;
        const targetTable = mapEntityToTable(rawEntity);

        if (!targetTable) continue;

        if (rawAction === 'DELETE') {
          const id = item.entityId || payload?.id || (typeof payload === 'string' ? payload : null);
          if (id) {
            await db.prepare(`DELETE FROM ${targetTable} WHERE id = ?`).bind(id).run();
            processedCount++;
          }
          continue;
        }

        if (!payload) continue;

        switch (targetTable) {
          case 'tenants':
            await upsertTenant(db, payload);
            processedCount++;
            break;
          case 'users':
            await upsertUser(db, payload);
            processedCount++;
            break;
          case 'properties':
            await upsertProperty(db, payload);
            processedCount++;
            break;
          case 'tenant_contacts':
            await upsertTenantContact(db, payload);
            processedCount++;
            break;
          case 'contracts':
            await upsertContract(db, payload);
            processedCount++;
            break;
          case 'payments':
            await upsertPayment(db, payload);
            processedCount++;
            break;
          case 'shared_services':
            await upsertSharedService(db, payload);
            processedCount++;
            break;
          case 'accounting':
            await upsertAccounting(db, payload);
            processedCount++;
            break;
        }
      }
    }

    return new Response(JSON.stringify({
      ok: true,
      message: 'Sincronización en Cloudflare D1 completada con éxito',
      processedCount,
      timestamp: new Date().toISOString()
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err: any) {
    console.error('Error en POST /api/sync:', err);
    return new Response(JSON.stringify({ error: err?.message || 'Fallo procesando sincronización' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
};

function mapEntityToTable(entity: string): string | null {
  const map: Record<string, string> = {
    tenant: 'tenants',
    tenants: 'tenants',
    user: 'users',
    users: 'users',
    property: 'properties',
    properties: 'properties',
    tenant_contact: 'tenant_contacts',
    tenant_contacts: 'tenant_contacts',
    tenantContact: 'tenant_contacts',
    tenantContacts: 'tenant_contacts',
    contract: 'contracts',
    contracts: 'contracts',
    payment: 'payments',
    payments: 'payments',
    shared_service: 'shared_services',
    shared_services: 'shared_services',
    sharedService: 'shared_services',
    sharedServices: 'shared_services',
    accounting: 'accounting'
  };
  return map[entity] || null;
}

function safeJsonParse(str: string, fallback: any) {
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

// Helpers de Upsert con consultas preparadas (Previene SQL Injection)
async function upsertTenant(db: any, t: any) {
  const now = new Date().toISOString();
  await db.prepare(`
    INSERT INTO tenants (id, name, nitOrId, ownerId, createdAt, updatedAt)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      nitOrId = excluded.nitOrId,
      ownerId = excluded.ownerId,
      updatedAt = excluded.updatedAt
  `).bind(
    t.id,
    t.name || 'Mi Organización',
    t.nitOrId || 'N/A',
    t.ownerId || '',
    t.createdAt || now,
    t.updatedAt || now
  ).run();
}

async function upsertUser(db: any, u: any) {
  const now = new Date().toISOString();
  // Ensure syncToken column exists gracefully (migration may not have run yet)
  try {
    await db.prepare('ALTER TABLE users ADD COLUMN syncToken TEXT').run();
  } catch { /* already exists */ }
  await db.prepare(`
    INSERT INTO users (id, tenantId, email, name, role, mfaEnabled, password, mfaSecret, habeasDataAccepted, habeasDataTimestamp, syncToken, createdAt, updatedAt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      tenantId = excluded.tenantId,
      email = excluded.email,
      name = excluded.name,
      role = excluded.role,
      mfaEnabled = excluded.mfaEnabled,
      password = excluded.password,
      mfaSecret = excluded.mfaSecret,
      habeasDataAccepted = excluded.habeasDataAccepted,
      habeasDataTimestamp = excluded.habeasDataTimestamp,
      syncToken = COALESCE(excluded.syncToken, users.syncToken),
      updatedAt = excluded.updatedAt
  `).bind(
    u.id,
    u.tenantId,
    (u.email || '').toLowerCase(),
    u.name || '',
    u.role || 'Owner',
    u.mfaEnabled ? 1 : 0,
    u.password || null,
    u.mfaSecret || null,
    u.habeasDataAccepted ? 1 : 0,
    u.habeasDataTimestamp || null,
    u.syncToken || null,
    u.createdAt || now,
    u.updatedAt || now
  ).run();
}

async function upsertProperty(db: any, p: any) {
  const now = new Date().toISOString();
  await db.prepare(`
    INSERT INTO properties (id, tenantId, name, type, destination, address, unitNumber, occupantsCount, hasSharedServices, adminFeeEnabled, adminFeeAmount, status, createdAt, updatedAt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      tenantId = excluded.tenantId,
      name = excluded.name,
      type = excluded.type,
      destination = excluded.destination,
      address = excluded.address,
      unitNumber = excluded.unitNumber,
      occupantsCount = excluded.occupantsCount,
      hasSharedServices = excluded.hasSharedServices,
      adminFeeEnabled = excluded.adminFeeEnabled,
      adminFeeAmount = excluded.adminFeeAmount,
      status = excluded.status,
      updatedAt = excluded.updatedAt
  `).bind(
    p.id,
    p.tenantId,
    p.name,
    p.type || 'Inmueble',
    p.destination || 'Vivienda',
    p.address || null,
    p.unitNumber || null,
    p.occupantsCount || 1,
    p.hasSharedServices ? 1 : 0,
    p.adminFeeEnabled ? 1 : 0,
    p.adminFeeAmount || 0,
    p.status || 'Disponible',
    p.createdAt || now,
    p.updatedAt || now
  ).run();
}

async function upsertTenantContact(db: any, tc: any) {
  const now = new Date().toISOString();
  await db.prepare(`
    INSERT INTO tenant_contacts (id, tenantId, fullName, docType, docNumber, phone, email, habeasDataAccepted, habeasDataTimestamp, createdAt, updatedAt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      tenantId = excluded.tenantId,
      fullName = excluded.fullName,
      docType = excluded.docType,
      docNumber = excluded.docNumber,
      phone = excluded.phone,
      email = excluded.email,
      habeasDataAccepted = excluded.habeasDataAccepted,
      habeasDataTimestamp = excluded.habeasDataTimestamp,
      updatedAt = excluded.updatedAt
  `).bind(
    tc.id,
    tc.tenantId,
    tc.fullName,
    tc.docType || 'CC',
    tc.docNumber || '',
    tc.phone || '',
    tc.email || '',
    tc.habeasDataAccepted ? 1 : 0,
    tc.habeasDataTimestamp || null,
    tc.createdAt || now,
    tc.updatedAt || now
  ).run();
}

async function upsertContract(db: any, c: any) {
  const now = new Date().toISOString();
  await db.prepare(`
    INSERT INTO contracts (id, tenantId, propertyId, tenantContactId, destination, startDate, durationMonths, monthlyRent, depositAmount, notes, status, clauses, signatureToken, signatureTokenExpires, signedAt, signedEvidence, terminationDetails, contractCategory, billingMode, serviceDescription, invoiceNumber, providerName, providerId, additionalSigners, certmailMessageId, certmailSentAt, certmailStatus, createdAt, updatedAt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      tenantId = excluded.tenantId,
      propertyId = excluded.propertyId,
      tenantContactId = excluded.tenantContactId,
      destination = excluded.destination,
      startDate = excluded.startDate,
      durationMonths = excluded.durationMonths,
      monthlyRent = excluded.monthlyRent,
      depositAmount = excluded.depositAmount,
      notes = excluded.notes,
      status = excluded.status,
      clauses = excluded.clauses,
      signatureToken = excluded.signatureToken,
      signatureTokenExpires = excluded.signatureTokenExpires,
      signedAt = excluded.signedAt,
      signedEvidence = excluded.signedEvidence,
      terminationDetails = excluded.terminationDetails,
      contractCategory = excluded.contractCategory,
      billingMode = excluded.billingMode,
      serviceDescription = excluded.serviceDescription,
      invoiceNumber = excluded.invoiceNumber,
      providerName = excluded.providerName,
      providerId = excluded.providerId,
      additionalSigners = excluded.additionalSigners,
      certmailMessageId = excluded.certmailMessageId,
      certmailSentAt = excluded.certmailSentAt,
      certmailStatus = excluded.certmailStatus,
      updatedAt = excluded.updatedAt
  `).bind(
    c.id,
    c.tenantId,
    c.propertyId,
    c.tenantContactId,
    c.destination || 'Vivienda',
    c.startDate,
    c.durationMonths || 12,
    c.monthlyRent || 0,
    c.depositAmount || 0,
    c.notes || null,
    c.status || 'Borrador',
    JSON.stringify(c.clauses || []),
    c.signatureToken || null,
    c.signatureTokenExpires || null,
    c.signedAt || null,
    c.signedEvidence ? JSON.stringify(c.signedEvidence) : null,
    c.terminationDetails ? JSON.stringify(c.terminationDetails) : null,
    c.contractCategory || 'Arrendamiento',
    c.billingMode || 'Mensual',
    c.serviceDescription || null,
    c.invoiceNumber || null,
    c.providerName || null,
    c.providerId || null,
    c.additionalSigners ? JSON.stringify(c.additionalSigners) : null,
    c.certmailMessageId || null,
    c.certmailSentAt || null,
    c.certmailStatus || null,
    c.createdAt || now,
    c.updatedAt || now
  ).run();
}

async function upsertPayment(db: any, p: any) {
  const now = new Date().toISOString();
  await db.prepare(`
    INSERT INTO payments (id, tenantId, contractId, propertyId, periodYearMonth, dueAmount, paidAmount, status, dueDate, installments, createdAt, updatedAt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      tenantId = excluded.tenantId,
      contractId = excluded.contractId,
      propertyId = excluded.propertyId,
      periodYearMonth = excluded.periodYearMonth,
      dueAmount = excluded.dueAmount,
      paidAmount = excluded.paidAmount,
      status = excluded.status,
      dueDate = excluded.dueDate,
      installments = excluded.installments,
      updatedAt = excluded.updatedAt
  `).bind(
    p.id,
    p.tenantId,
    p.contractId,
    p.propertyId,
    p.periodYearMonth,
    p.dueAmount || 0,
    p.paidAmount || 0,
    p.status || 'Pendiente',
    p.dueDate || '',
    JSON.stringify(p.installments || []),
    p.createdAt || now,
    p.updatedAt || now
  ).run();
}

async function upsertSharedService(db: any, s: any) {
  const now = new Date().toISOString();
  await db.prepare(`
    INSERT INTO shared_services (id, tenantId, propertyId, period, totalAmount, details, isPaid, createdAt, updatedAt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      tenantId = excluded.tenantId,
      propertyId = excluded.propertyId,
      period = excluded.period,
      totalAmount = excluded.totalAmount,
      details = excluded.details,
      isPaid = excluded.isPaid,
      updatedAt = excluded.updatedAt
  `).bind(
    s.id,
    s.tenantId,
    s.propertyId,
    s.period || '',
    s.totalAmount || 0,
    JSON.stringify(s.details || {}),
    s.isPaid ? 1 : 0,
    s.createdAt || now,
    s.updatedAt || now
  ).run();
}

async function upsertAccounting(db: any, a: any) {
  const now = new Date().toISOString();
  await db.prepare(`
    INSERT INTO accounting (id, tenantId, propertyId, type, category, amount, description, date, createdAt, updatedAt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      tenantId = excluded.tenantId,
      propertyId = excluded.propertyId,
      type = excluded.type,
      category = excluded.category,
      amount = excluded.amount,
      description = excluded.description,
      date = excluded.date,
      updatedAt = excluded.updatedAt
  `).bind(
    a.id,
    a.tenantId,
    a.propertyId || null,
    a.type || 'Ingreso',
    a.category || 'Arriendo',
    a.amount || 0,
    a.description || '',
    a.date || now.split('T')[0],
    a.createdAt || now,
    a.updatedAt || now
  ).run();
}


// ── M4: CORS Headers restringidos a dominio oficial ──
export const onRequestOptions: PagesFunction = async () => {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': 'https://arriendapp.pages.dev',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Max-Age': '86400',
    }
  });
};
