interface Env {
  DB?: any;
  arriendapp_db?: any;
}

const getDb = (env: Env) => env.DB || env.arriendapp_db;

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const db = getDb(context.env);
  if (!db) {
    return new Response(JSON.stringify({ error: 'Base de datos D1 no configurada' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const contractId = String(context.params.id || '');
  const body: any = await context.request.json().catch(() => null);
  const signedEvidence = body?.signedEvidence;
  if (!signedEvidence || !signedEvidence.documentHashSha256) {
    return new Response(JSON.stringify({ error: 'Evidencia de firma inválida' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const existing = await db.prepare('SELECT * FROM contracts WHERE id = ? LIMIT 1').bind(contractId).first();
  if (!existing) {
    return new Response(JSON.stringify({ error: 'Contrato no encontrado' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const now = new Date().toISOString();
  const clientIp = context.request.headers.get('cf-connecting-ip') || context.request.headers.get('x-forwarded-for') || '127.0.0.1';
  const enrichedEvidence = {
    ...signedEvidence,
    ip: signedEvidence.ip || clientIp,
    timestamp: signedEvidence.timestamp || now
  };

  const signerId = body?.signerId ? String(body.signerId) : null;
  if (signerId) {
    const existingSigners = existing.additionalSigners ? JSON.parse(existing.additionalSigners) : [];
    const updatedSigners = existingSigners.map((s: any) =>
      s.id === signerId ? { ...s, signedAt: now, signedEvidence: enrichedEvidence } : s
    );
    await db.prepare(`
      UPDATE contracts
      SET additionalSigners = ?, updatedAt = ?
      WHERE id = ?
    `).bind(JSON.stringify(updatedSigners), now, contractId).run();

    return new Response(JSON.stringify({
      success: true,
      contract: {
        ...existing,
        additionalSigners: updatedSigners,
        updatedAt: now
      }
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const colDate = new Date(Date.now() - 5 * 3600000).toISOString().split('T')[0];
  await db.prepare(`
    UPDATE contracts
    SET status = 'Activo', startDate = ?, signedAt = ?, signedEvidence = ?, updatedAt = ?
    WHERE id = ?
  `).bind(colDate, now, JSON.stringify(enrichedEvidence), now, contractId).run();

  return new Response(JSON.stringify({
    success: true,
    contract: {
      ...existing,
      status: 'Activo',
      startDate: colDate,
      signedAt: now,
      signedEvidence: enrichedEvidence,
      updatedAt: now
    }
  }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' }
  });
};
