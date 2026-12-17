import { db } from './index';

export async function seedInitialDataIfNeeded(): Promise<string> {
  const now = new Date().toISOString();

    // ── NOTA DE SEGURIDAD: Los datos personales reales se registran a través del flujo normal ──
  // Los usuarios reales deben registrarse usando el formulario de la aplicación.
  // Este seed solo contiene datos de demostración.

  // 3. Verificar si existen datos demo generales
  const tenantsCount = await db.tenants.count();
  const demoTenantExists = await db.tenants.get('tenant_demo_1');
  const demoOwnerExists = await db.users.get('user_demo_owner');

  if (demoTenantExists && demoOwnerExists) {
    return 'tenant_demo_1';
  }

  const tenantId = 'tenant_demo_1';
  const ownerId = 'user_demo_owner';

  // 1. Tenant Demo
  await db.tenants.add({
    id: tenantId,
    name: 'Inversiones Inmobiliarias Bogotá SAS',
    nitOrId: '901.458.123-4',
    ownerId,
    createdAt: now,
    updatedAt: now
  });

  // 2. User Owner Demo
  const existingOwner = await db.users.filter(u => u.email.toLowerCase() === 'admin@arriendapp.co').first();
  if (!existingOwner) {
    await db.users.add({
      id: ownerId,
      tenantId,
      email: 'admin@arriendapp.co',
      name: 'Carlos Mendoza',
      role: 'Owner',
      password: 'Admin$123456',
      mfaEnabled: false
    });
  }

  // 3. Inmuebles Demo
  const prop1Id = 'prop_apto_302';
  const prop2Id = 'prop_apto_501';
  const prop3Id = 'prop_parqueadero_12';

  await db.properties.bulkAdd([
    {
      id: prop1Id,
      tenantId,
      name: 'Apto 302 - Edificio Los Rosales',
      type: 'Inmueble',
      address: 'Calle 72 # 9-45, Bogotá D.C.',
      unitNumber: '302',
      occupantsCount: 3,
      hasSharedServices: true,
      adminFeeEnabled: true,
      adminFeeAmount: 180000,
      status: 'Arrendado',
      createdAt: now,
      updatedAt: now
    },
    {
      id: prop2Id,
      tenantId,
      name: 'Apto 501 - Torre El Nogal',
      type: 'Inmueble',
      address: 'Cra 11 # 82-10, Bogotá D.C.',
      unitNumber: '501',
      occupantsCount: 2,
      hasSharedServices: false,
      adminFeeEnabled: true,
      adminFeeAmount: 250000,
      status: 'Disponible',
      createdAt: now,
      updatedAt: now
    },
    {
      id: prop3Id,
      tenantId,
      name: 'Vehículo Camioneta Renault Duster',
      type: 'Vehículo',
      address: 'Parqueadero Central',
      unitNumber: 'Placa KLM-890',
      occupantsCount: 1,
      hasSharedServices: false,
      adminFeeEnabled: false,
      status: 'Arrendado',
      createdAt: now,
      updatedAt: now
    }
  ]);

  // 4. Arrendatario Demo
  const tenantContactId = 'tenant_juan_perez';
  await db.tenantContacts.add({
    id: tenantContactId,
    tenantId,
    fullName: 'Juan Camilo Pérez Gómez',
    docType: 'CC',
    docNumber: '1018459320',
    phone: '3157894512',
    email: 'juan.perez.demo@gmail.com',
    habeasDataAccepted: true,
    habeasDataTimestamp: now,
    createdAt: now,
    updatedAt: now
  });

  // 5. Contrato Demo Activo
  const contract1Id = 'contrato_2026_001';
  await db.contracts.add({
    id: contract1Id,
    tenantId,
    propertyId: prop1Id,
    tenantContactId,
    startDate: '2026-01-01',
    durationMonths: 12,
    monthlyRent: 1950000,
    depositAmount: 0,
    status: 'Activo',
    clauses: [
      'PRIMERA. OBJETO: El Arrendador entrega al Arrendatario el uso del Inmueble Apto 302 destinado exclusivamente a vivienda familiar.',
      'SEGUNDA. CANON DE ARRENDAMIENTO: El valor mensual pactado es de $1.950.000 COP, pagaderos dentro de los primeros 5 días calendario de cada mes.',
      'TERCERA. INCREMENTOS: Vencido el término de doce (12) meses de ejecución, el canon se reajustará según el IPC legal conforme al artículo 20 de la Ley 820 de 2003.',
      'CUARTA. SERVICIOS PÚBLICOS: Serán cancelados por el Arrendatario según su consumo y facturación prorrateada.',
      'QUINTA. VALIDEZ PROBATORIA Y FIRMA ELECTRÓNICA: Las partes acuerdan dotar de plena validez jurídica a la firma electrónica conforme a la Ley 527 de 1999 y Decreto 2364 de 2012.'
    ],
    signatureToken: 'sig_token_demo_abc123',
    signedAt: '2026-01-01T10:30:00Z',
    signedEvidence: {
      otpCode: '849201',
      ip: '190.142.67.12',
      geolocation: { latitude: 4.6534, longitude: -74.0567 },
      documentHashSha256: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
      timestamp: '2026-01-01T10:30:00Z'
    },
    createdAt: '2026-01-01T09:00:00Z',
    updatedAt: '2026-01-01T10:30:00Z'
  });

  // 6. Pagos Demo
  await db.payments.bulkAdd([
    {
      id: 'pay_2026_08',
      tenantId,
      contractId: contract1Id,
      propertyId: prop1Id,
      periodYearMonth: '2026-08',
      dueAmount: 1950000,
      paidAmount: 1950000,
      status: 'Pagado',
      dueDate: '2026-08-05',
      installments: [
        {
          id: 'inst_1',
          amount: 1950000,
          paymentDate: '2026-08-04',
          paymentMethod: 'Transferencia',
          notes: 'Pago canon agosto Bancolombia'
        }
      ],
      createdAt: '2026-08-01',
      updatedAt: '2026-08-04'
    },
    {
      id: 'pay_2026_09',
      tenantId,
      contractId: contract1Id,
      propertyId: prop1Id,
      periodYearMonth: '2026-09',
      dueAmount: 1950000,
      paidAmount: 1000000,
      status: 'Parcial',
      dueDate: '2026-09-05',
      installments: [
        {
          id: 'inst_2',
          amount: 1000000,
          paymentDate: '2026-09-03',
          paymentMethod: 'Nequi',
          notes: 'Abono 1 de septiembre'
        }
      ],
      createdAt: '2026-09-01',
      updatedAt: '2026-09-03'
    }
  ]);

  // 7. Servicios Compartidos Demo
  await db.sharedServices.add({
    id: 'serv_2026_09_agua',
    tenantId,
    propertyId: prop1Id,
    serviceName: 'Acueducto y Alcantarillado (Agua)',
    billPeriod: '2026-09',
    totalAmount: 240000,
    prorateMethod: 'Por cabezas',
    units: [
      { unitName: 'Apto 301 (2 personas)', factor: 2, calculatedAmount: 96000, isPaid: true, paidAt: '2026-09-03' },
      { unitName: 'Apto 302 (3 personas)', factor: 3, calculatedAmount: 144000, isPaid: false }
    ],
    createdAt: now,
    updatedAt: now
  });

  // 8. Contabilidad Demo
  await db.accounting.bulkAdd([
    {
      id: 'acc_01',
      tenantId,
      propertyId: prop1Id,
      type: 'Ingreso',
      category: 'Canon Arrendamiento',
      amount: 1950000,
      date: '2026-08-04',
      description: 'Ingreso canon Apto 302 mes Agosto',
      createdAt: '2026-08-04',
      updatedAt: '2026-08-04'
    },
    {
      id: 'acc_02',
      tenantId,
      propertyId: prop1Id,
      type: 'Gasto',
      category: 'Mantenimiento y Reparación',
      amount: 120000,
      date: '2026-08-15',
      description: 'Reparación grifería baño principal',
      createdAt: '2026-08-15',
      updatedAt: '2026-08-15'
    },
    {
      id: 'acc_03',
      tenantId,
      propertyId: prop1Id,
      type: 'Gasto',
      category: 'Administración Edificio',
      amount: 180000,
      date: '2026-08-10',
      description: 'Cuota ordinaria administración agosto',
      createdAt: '2026-08-10',
      updatedAt: '2026-08-10'
    }
  ]);

  return tenantId;
}
