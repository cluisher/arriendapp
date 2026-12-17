interface Env {
  DB?: any;
  arriendapp_db?: any;
}

const getDb = (env: Env) => env.DB || env.arriendapp_db;

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const db = getDb(context.env);
  if (!db) {
    return new Response(JSON.stringify({ error: 'Base de datos D1 no configurada' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const contractId = String(context.params.id || '');
  const row: any = await db.prepare('SELECT * FROM contracts WHERE id = ? LIMIT 1').bind(contractId).first();
  if (!row) {
    return new Response(JSON.stringify({ error: 'Contrato no encontrado en el servidor' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const [property, tenantContact, landlordTenant] = await Promise.all([
    db.prepare('SELECT * FROM properties WHERE id = ? LIMIT 1').bind(row.propertyId).first(),
    db.prepare('SELECT * FROM tenant_contacts WHERE id = ? LIMIT 1').bind(row.tenantContactId).first(),
    db.prepare('SELECT * FROM tenants WHERE id = ? LIMIT 1').bind(row.tenantId).first()
  ]);

  const contract = {
    ...row,
    clauses: row.clauses ? JSON.parse(row.clauses) : [],
    additionalSigners: row.additionalSigners ? JSON.parse(row.additionalSigners) : undefined,
    signedEvidence: row.signedEvidence ? JSON.parse(row.signedEvidence) : undefined,
    terminationDetails: row.terminationDetails ? JSON.parse(row.terminationDetails) : undefined
  };

  return new Response(JSON.stringify({ contract, property, tenantContact, landlordTenant }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' }
  });
};
