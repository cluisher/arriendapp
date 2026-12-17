import React, { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import confetti from 'canvas-confetti';
import { db, queueSync, type LocalProperty, type LocalTenantContact, type LocalContract, type LocalPayment, type LocalSharedService, type LocalAccounting, type LocalUser, type LocalTenant, type PaymentInstallment, type AdditionalSigner } from './db/index';
import { seedInitialDataIfNeeded } from './db/seed';
import { syncService, type SyncState } from './utils/syncService';
import { Navigation, type NavTab } from './components/Navigation';

// Páginas / Módulos
import { DashboardTab } from './pages/DashboardTab';
import { PropertiesTab } from './pages/PropertiesTab';
import { TenantsTab } from './pages/TenantsTab';
import { ContractsTab } from './pages/ContractsTab';
import { PaymentsTab } from './pages/PaymentsTab';
import { SharedServicesTab } from './pages/SharedServicesTab';
import { AccountingTab } from './pages/AccountingTab';
import { NotificationsTab } from './pages/NotificationsTab';
import { ReportsTab } from './pages/ReportsTab';
import { SecurityTab } from './pages/SecurityTab';
import { SuperAdminTab } from './pages/SuperAdminTab';
import { SignContractModal } from './pages/SignContractModal';
import { AuthModal } from './components/AuthModal';
import { AuthScreen } from './pages/AuthScreen';
import { QuickStartWizardModal, type QuickStartData } from './components/QuickStartWizardModal';
import { NotificationContainer } from './components/NotificationModal';
import { notify } from './utils/notify';

export const App: React.FC = () => {
  const [currentTab, setCurrentTab] = useState<NavTab>('dashboard');
  const [syncState, setSyncState] = useState<SyncState>('synced');
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [signingContract, setSigningContract] = useState<LocalContract | null>(null);
  const [signingSignerId, setSigningSignerId] = useState<string | null>(null);
  const [remoteSignContext, setRemoteSignContext] = useState<{
    property?: LocalProperty;
    tenantContact?: LocalTenantContact;
  } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isQuickStartOpen, setIsQuickStartOpen] = useState(false);
  const [hasPromptedWizard, setHasPromptedWizard] = useState(false);

  // Tenant y Usuario Activo persistido
  const [activeTenantId, setActiveTenantId] = useState<string | null>(() => localStorage.getItem('arriendapp_active_tenant_id'));
  const [activeUserId, setActiveUserId] = useState<string | null>(() => localStorage.getItem('arriendapp_active_user_id'));

  // Inicialización de datos
  useEffect(() => {
    seedInitialDataIfNeeded().then(() => {
      const savedTenantId = localStorage.getItem('arriendapp_active_tenant_id');
      if (savedTenantId) {
        syncService.pullRemoteData(savedTenantId).catch(console.warn);
        syncService.pushFullLocalDatabase(savedTenantId).catch(console.warn);
      }
    }).catch(console.error);

    const unsubscribe = syncService.subscribe((state, count) => {
      setSyncState(state);
      setPendingSyncCount(count);
    });

    // Detectar si el usuario ingresó por un enlace directo de firma (?signContractId=...&signerId=...)
    const urlParams = new URLSearchParams(window.location.search);
    const signId = urlParams.get('signContractId');
    const signerIdParam = urlParams.get('signerId');
    if (signerIdParam) setSigningSignerId(signerIdParam);
    if (signId) {
      db.contracts.get(signId).then(async (c) => {
        if (c) {
          setSigningContract(c);
          return;
        }
        try {
          const res = await fetch(`/api/contracts/${encodeURIComponent(signId)}/public`);
          if (res.ok) {
            const data = await res.json();
            if (data?.contract) {
              setSigningContract(data.contract);
              setRemoteSignContext({
                property: data.property,
                tenantContact: data.tenantContact
              });
            }
          }
        } catch (err) {
          console.error('Error cargando contrato remoto para firma:', err);
        }
      }).catch(console.error);
    }

    return () => unsubscribe();
  }, []);

  const showToast = (msg: string) => {
    notify.success(msg);
  };

  // Queries reactivas globales para usuarios y tenants
  const allTenants = useLiveQuery(() => db.tenants.toArray()) || [];
  const allUsers = useLiveQuery(() => db.users.toArray()) || [];

  // Tenant y Usuario Activo con fallback seguro
  const activeTenant: LocalTenant =
    allTenants.find(t => t.id === activeTenantId) ||
    allTenants.find(t => t.id === 'tenant_demo_1') ||
    allTenants.find(t => t.id !== 'tenant_datatools_superadmin') ||
    allTenants[0] || {
      id: 'tenant_demo_1',
      name: 'Inversiones Inmobiliarias Bogotá SAS',
      nitOrId: '901.458.123-4',
      ownerId: 'user_demo_owner',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

  const activeUser: LocalUser =
    allUsers.find(u => u.id === activeUserId && u.tenantId === activeTenant.id) ||
    allUsers.find(u => u.tenantId === activeTenant.id && u.role !== 'SuperAdmin') ||
    allUsers.find(u => u.tenantId === activeTenant.id) ||
    allUsers.find(u => u.id === 'user_demo_owner' || u.email === 'admin@arriendapp.co') ||
    allUsers.find(u => u.role !== 'SuperAdmin') ||
    allUsers[0] || {
      id: 'user_demo_owner',
      tenantId: activeTenant.id,
      email: 'admin@arriendapp.co',
      name: 'Carlos Mendoza',
      role: 'Owner',
      mfaEnabled: false
    };

  // Queries reactivas aisladas por Tenant (Aislamiento Multi-tenant estricto)
  const properties = useLiveQuery(
    () => db.properties.where('tenantId').equals(activeTenant.id).toArray(),
    [activeTenant.id]
  ) || [];

  const tenantContacts = useLiveQuery(
    () => db.tenantContacts.where('tenantId').equals(activeTenant.id).toArray(),
    [activeTenant.id]
  ) || [];

  const contracts = useLiveQuery(
    () => db.contracts.where('tenantId').equals(activeTenant.id).toArray(),
    [activeTenant.id]
  ) || [];

  const payments = useLiveQuery(
    () => db.payments.where('tenantId').equals(activeTenant.id).toArray(),
    [activeTenant.id]
  ) || [];

  const sharedServices = useLiveQuery(
    () => db.sharedServices.where('tenantId').equals(activeTenant.id).toArray(),
    [activeTenant.id]
  ) || [];

  const accounting = useLiveQuery(
    () => db.accounting.where('tenantId').equals(activeTenant.id).toArray(),
    [activeTenant.id]
  ) || [];

  const tenantUsers = useLiveQuery(
    () => db.users.where('tenantId').equals(activeTenant.id).toArray(),
    [activeTenant.id]
  ) || [];

  const handleSelectAccount = (tenantId: string, userId: string) => {
    setActiveTenantId(tenantId);
    setActiveUserId(userId);
    localStorage.setItem('arriendapp_active_tenant_id', tenantId);
    localStorage.setItem('arriendapp_active_user_id', userId);
    localStorage.setItem('arriendapp_has_logged_in', 'true');
    syncService.pullRemoteData(tenantId).catch(console.warn);
    syncService.pushFullLocalDatabase(tenantId).catch(console.warn);
    const user = allUsers.find(u => u.id === userId);
    if (user) {
      localStorage.setItem('arriendapp_last_email', user.email);
    }
    const target = allTenants.find(t => t.id === tenantId);
    showToast(`Espacio activo: ${target ? target.name : 'Inmobiliaria'}`);
  };

  const handleLogout = () => {
    setActiveTenantId(null);
    setActiveUserId(null);
    localStorage.removeItem('arriendapp_active_tenant_id');
    localStorage.removeItem('arriendapp_active_user_id');
    localStorage.setItem('arriendapp_has_logged_in', 'true');
    showToast('Sesión cerrada.');
  };

  // Auto-recuperación de inmuebles y contactos creados mientras se estaba en un nuevo tenant
  useEffect(() => {
    if (!activeTenant?.id || activeTenant.id === 'tenant_demo_1') return;

    const recoverOrphanData = async () => {
      const demoPropIds = ['prop_apto_302', 'prop_apto_501', 'prop_parqueadero_12'];
      const misassigned = await db.properties
        .where('tenantId')
        .equals('tenant_demo_1')
        .filter(p => !demoPropIds.includes(p.id))
        .toArray();

      for (const prop of misassigned) {
        await db.properties.update(prop.id, { tenantId: activeTenant.id });
      }

      const demoTenantDocNumbers = ['1020456789', '52890123'];
      const misassignedTenants = await db.tenantContacts
        .where('tenantId')
        .equals('tenant_demo_1')
        .filter(t => !demoTenantDocNumbers.includes(t.docNumber))
        .toArray();

      for (const t of misassignedTenants) {
        await db.tenantContacts.update(t.id, { tenantId: activeTenant.id });
      }
    };

    recoverOrphanData().catch(console.error);
  }, [activeTenant?.id]);

  // Auto-apertura del Asistente Express para tenants sin inmuebles
  useEffect(() => {
    if (activeTenant?.id && properties.length === 0 && !hasPromptedWizard) {
      const dismissed = sessionStorage.getItem(`wizard_dismissed_${activeTenant.id}`);
      if (!dismissed) {
        setIsQuickStartOpen(true);
        setHasPromptedWizard(true);
      }
    }
  }, [activeTenant?.id, properties.length, hasPromptedWizard]);

  const handleCloseWizard = () => {
    setIsQuickStartOpen(false);
    if (activeTenant?.id) {
      sessionStorage.setItem(`wizard_dismissed_${activeTenant.id}`, 'true');
    }
  };

  // Puesta en marcha Express (Inmueble + Inquilino + Contrato + Pago)
  const handleQuickStartComplete = async (data: QuickStartData) => {
    const now = new Date().toISOString();

    // 1. Crear Inmueble
    const propId = 'prop_' + Math.random().toString(36).substring(2, 9);
    const fullAddress = data.address + (data.city ? `, ${data.city}` : '');
    const newProperty: LocalProperty = {
      id: propId,
      tenantId: activeTenant.id,
      name: data.propertyName,
      type: data.propertyType,
      address: fullAddress,
      unitNumber: data.unitNumber || undefined,
      occupantsCount: 1,
      hasSharedServices: data.hasSharedServices,
      adminFeeEnabled: false,
      status: 'Arrendado',
      createdAt: now,
      updatedAt: now
    };
    await db.properties.add(newProperty);
    await queueSync(activeTenant.id, 'property', propId, 'CREATE', newProperty);

    // 2. Crear Inquilino
    const tenantContactId = 'tenant_' + Math.random().toString(36).substring(2, 9);
    const newContact: LocalTenantContact = {
      id: tenantContactId,
      tenantId: activeTenant.id,
      fullName: data.tenantName,
      docType: data.tenantDocType,
      docNumber: data.tenantDocNumber,
      phone: data.tenantPhone,
      email: data.tenantEmail,
      habeasDataAccepted: data.habeasDataAccepted,
      habeasDataTimestamp: now,
      createdAt: now,
      updatedAt: now
    };
    await db.tenantContacts.add(newContact);
    await queueSync(activeTenant.id, 'tenant_contact', tenantContactId, 'CREATE', newContact);

    // 3. Crear Contrato Legal Minerva
    const contractId = 'contrato_' + Math.random().toString(36).substring(2, 9);
    const newContract: LocalContract = {
      id: contractId,
      tenantId: activeTenant.id,
      propertyId: propId,
      tenantContactId: tenantContactId,
      startDate: data.startDate,
      durationMonths: Number(data.durationMonths) || 12,
      monthlyRent: Number(data.monthlyRent),
      depositAmount: 0,
      status: 'Activo',
      clauses: [
        'Canon mensual pagadero anticipadamente dentro de los primeros 5 días hábiles de cada período.',
        'Incremento anual indexado al IPC certificado por el DANE de acuerdo con el Art. 20 de la Ley 820 de 2003.',
        'Destinación exclusiva del inmueble para vivienda urbana o comercio lícito según su naturaleza.',
        'Prohibición expresa de subarriendo o cesión no autorizada por escrito por el arrendador.',
        'Autorización de contacto y notificaciones bajo el régimen legal de la Ley 2300 de 2023.'
      ],
      createdAt: now,
      updatedAt: now
    };
    await db.contracts.add(newContract);
    await queueSync(activeTenant.id, 'contract', contractId, 'CREATE', newContract);

    // 4. Crear Cuenta de Cobro / Pago Inicial si se marcó
    if (data.generateFirstBill) {
      const curPeriod = new Date().toISOString().substring(0, 7); // "YYYY-MM"
      const paymentId = 'pay_' + Math.random().toString(36).substring(2, 9);
      const firstPayment: LocalPayment = {
        id: paymentId,
        tenantId: activeTenant.id,
        contractId: contractId,
        propertyId: propId,
        periodYearMonth: curPeriod,
        dueAmount: Number(data.monthlyRent),
        paidAmount: 0,
        status: 'Pendiente',
        dueDate: `${curPeriod}-${String(data.payDueDay).padStart(2, '0')}`,
        installments: [],
        createdAt: now,
        updatedAt: now
      };
      await db.payments.add(firstPayment);
      await queueSync(activeTenant.id, 'payment', paymentId, 'CREATE', firstPayment);
    }

    await syncService.updatePendingCount();

    confetti({
      particleCount: 90,
      spread: 60,
      origin: { y: 0.6 }
    });

    showToast('¡Inmueble, inquilino y contrato Minerva puestos en marcha con éxito!');
  };

  // --- Handlers de Mutación Local + Cola de Sincronización ---

  // Inmuebles
  const handleAddProperty = async (data: Omit<LocalProperty, 'id' | 'createdAt' | 'updatedAt'>) => {
    const id = 'prop_' + Math.random().toString(36).substring(2, 9);
    const now = new Date().toISOString();
    const newProperty: LocalProperty = { ...data, tenantId: activeTenant.id, id, createdAt: now, updatedAt: now };
    await db.properties.add(newProperty);
    await queueSync(activeTenant.id, 'property', id, 'CREATE', newProperty);
    await syncService.updatePendingCount();
    showToast('Inmueble registrado correctamente.');
  };

  const handleUpdateProperty = async (id: string, updates: Partial<LocalProperty>) => {
    const now = new Date().toISOString();
    await db.properties.update(id, { ...updates, updatedAt: now });
    await queueSync(activeTenant.id, 'property', id, 'UPDATE', updates);

    // Si la propiedad cambió su destinación o si es comercial (ej: unidad "Local"), sincronizar contratos vinculados
    const targetDest = updates.destination || (
      (updates.unitNumber && /local|comercio|oficina|bodega/i.test(updates.unitNumber)) ||
      (updates.name && /local|comercio|oficina|bodega/i.test(updates.name))
        ? 'Comercial'
        : undefined
    );

    if (targetDest) {
      const associatedContracts = await db.contracts.where('propertyId').equals(id).toArray();
      for (const c of associatedContracts) {
        await db.contracts.update(c.id, { destination: targetDest, updatedAt: now });
        await queueSync(activeTenant.id, 'contract', c.id, 'UPDATE', { destination: targetDest });
      }
    }

    await syncService.updatePendingCount();
    showToast('Inmueble actualizado correctamente.');
  };

  const handleUpdateTenant = async (id: string, updates: Partial<LocalTenantContact>) => {
    const now = new Date().toISOString();
    await db.tenantContacts.update(id, { ...updates, updatedAt: now });
    await queueSync(activeTenant.id, 'tenant_contact', id, 'UPDATE', updates);
    await syncService.updatePendingCount();
    showToast('Datos del arrendatario actualizados correctamente.');
  };

  const handleUpdateContract = async (id: string, updates: Partial<LocalContract>) => {
    const now = new Date().toISOString();
    await db.contracts.update(id, { ...updates, updatedAt: now });
    await queueSync(activeTenant.id, 'contract', id, 'UPDATE', updates);

    // Si cambió el valor del contrato, sincronizar cuotas/pagos pendientes o vencidos vinculados
    if (updates.monthlyRent !== undefined) {
      const linkedPayments = await db.payments.where('contractId').equals(id).toArray();
      for (const p of linkedPayments) {
        if (p.status === 'Pendiente' || p.status === 'Vencido') {
          await db.payments.update(p.id, { dueAmount: Number(updates.monthlyRent), updatedAt: now });
          await queueSync(activeTenant.id, 'payment', p.id, 'UPDATE', { dueAmount: Number(updates.monthlyRent) });
        }
      }
    }

    await syncService.updatePendingCount();
    showToast('Contrato actualizado correctamente.');
  };

  const handleUpdateProfile = async (userData: Partial<LocalUser>, tenantData: Partial<LocalTenant>) => {
    const now = new Date().toISOString();
    if (activeUserId && Object.keys(userData).length > 0) {
      await db.users.update(activeUserId, { ...userData });
      if (userData.email) {
        localStorage.setItem('arriendapp_last_email', userData.email);
      }
    }
    if (activeTenantId && Object.keys(tenantData).length > 0) {
      await db.tenants.update(activeTenantId, { ...tenantData, updatedAt: now });
    }
    showToast('Perfil y datos de la empresa actualizados exitosamente.');
  };

  const handleUpdatePropertyStatus = async (id: string, status: LocalProperty['status']) => {
    await db.properties.update(id, { status, updatedAt: new Date().toISOString() });
    await queueSync(activeTenant.id, 'property', id, 'UPDATE', { status });
    await syncService.updatePendingCount();
    showToast('Estado del inmueble actualizado.');
  };

  // Arrendatarios
  const handleAddTenant = async (data: Omit<LocalTenantContact, 'id' | 'createdAt' | 'updatedAt'>) => {
    const id = 'tenant_' + Math.random().toString(36).substring(2, 9);
    const now = new Date().toISOString();
    const newTenant: LocalTenantContact = { ...data, tenantId: activeTenant.id, id, createdAt: now, updatedAt: now };
    await db.tenantContacts.add(newTenant);
    await queueSync(activeTenant.id, 'tenant_contact', id, 'CREATE', newTenant);
    await syncService.updatePendingCount();
    showToast('Arrendatario registrado con autorización Habeas Data.');
  };

  // Contratos
  const handleAddContract = async (data: Omit<LocalContract, 'id' | 'createdAt' | 'updatedAt'>) => {
    const id = 'contrato_' + Math.random().toString(36).substring(2, 9);
    const now = new Date().toISOString();
    const newContract: LocalContract = { ...data, tenantId: activeTenant.id, id, createdAt: now, updatedAt: now };
    await db.contracts.add(newContract);
    await queueSync(activeTenant.id, 'contract', id, 'CREATE', newContract);

    // Crear registro de pago inicial
    const paymentId = 'pay_' + Math.random().toString(36).substring(2, 9);
    const firstPayment: LocalPayment = {
      id: paymentId,
      tenantId: activeTenant.id,
      contractId: id,
      propertyId: data.propertyId,
      periodYearMonth: '2026-09',
      dueAmount: data.monthlyRent,
      paidAmount: 0,
      status: 'Pendiente',
      dueDate: '2026-09-05',
      installments: [],
      createdAt: now,
      updatedAt: now
    };
    await db.payments.add(firstPayment);

    // Actualizar inmueble a Arrendado
    await db.properties.update(data.propertyId, { status: 'Arrendado', updatedAt: now });

    await syncService.updatePendingCount();
    showToast('Contrato creado y enviado a proceso de firma electrónica.');
  };

  const handleTerminateContract = async (id: string, reason: string, finalBalance: number) => {
    const now = new Date().toISOString();
    const target = contracts.find(c => c.id === id);
    if (!target) return;

    await db.contracts.update(id, {
      status: 'Terminado',
      terminationDetails: {
        effectiveDate: now.split('T')[0],
        reason,
        finalBalance,
        depositRefund: 0
      },
      updatedAt: now
    });

    // Liberar inmueble
    await db.properties.update(target.propertyId, { status: 'Disponible', updatedAt: now });

    await queueSync(activeTenant.id, 'contract', id, 'UPDATE', { status: 'Terminado' });
    await syncService.updatePendingCount();
    showToast('Contrato terminado formalmente. Inmueble disponible.');
  };

  const handleRenewContract = async (source: LocalContract) => {
    const id = 'contrato_' + Math.random().toString(36).substring(2, 9);
    const now = new Date().toISOString();
    const newContract: LocalContract = {
      ...source,
      id,
      startDate: now.split('T')[0],
      status: 'PendienteFirma',
      signedAt: undefined,
      signedEvidence: undefined,
      terminationDetails: undefined,
      signatureToken: 'token_' + Math.random().toString(36).substring(2, 10),
      createdAt: now,
      updatedAt: now
    };
    await db.contracts.add(newContract);
    await syncService.updatePendingCount();
    showToast('Renovación generada. Nuevo contrato listo para firma.');
  };

  // Firma electrónica exitosa
  const handleSignatureSuccess = async (evidence: any) => {
    if (!signingContract) return;
    const now = new Date().toISOString();

    const localExists = await db.contracts.get(signingContract.id);
    const colDate = new Date(Date.now() - 5 * 3600000).toISOString().split('T')[0];
    if (signingSignerId && signingContract.additionalSigners) {
      const updatedSigners = signingContract.additionalSigners.map(s =>
        s.id === signingSignerId ? { ...s, signedAt: now, signedEvidence: evidence } : s
      );
      if (localExists) {
        await db.contracts.update(signingContract.id, { additionalSigners: updatedSigners, updatedAt: now });
        await queueSync(activeTenant.id, 'contract', signingContract.id, 'UPDATE', { additionalSigners: updatedSigners });
        await syncService.updatePendingCount();
      }
      fetch(`/api/contracts/${encodeURIComponent(signingContract.id)}/sign-public`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ signedEvidence: evidence, signerId: signingSignerId })
      }).catch(console.warn);
    } else {
      if (localExists) {
        await db.contracts.update(signingContract.id, {
          status: 'Activo',
          startDate: colDate,
          signedAt: now,
          signedEvidence: evidence,
          updatedAt: now
        });

        await queueSync(activeTenant.id, 'contract', signingContract.id, 'UPDATE', {
          status: 'Activo',
          startDate: colDate,
          signedAt: now,
          signedEvidence: evidence
        });

        await syncService.updatePendingCount();
      }

      // Persistir firma en el servidor (soporte para firma remota desde correo certificado)
      fetch(`/api/contracts/${encodeURIComponent(signingContract.id)}/sign-public`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ signedEvidence: evidence })
      }).catch(console.warn);
    }

    confetti({
      particleCount: 80,
      spread: 60,
      origin: { y: 0.7 }
    });

    showToast('¡Contrato suscrito y formalizado con firma electrónica válida!');
  };

  // Pagos y Abonos
  const handleRegisterInstallment = async (paymentId: string, installment: PaymentInstallment) => {
    const target = payments.find(p => p.id === paymentId);
    if (!target) return;

    const newInstallments = [...(target.installments || []), installment];
    const newPaidAmount = newInstallments.reduce((sum, inst) => sum + inst.amount, 0);
    const newStatus: LocalPayment['status'] =
      newPaidAmount >= target.dueAmount ? 'Pagado' : newPaidAmount > 0 ? 'Parcial' : 'Pendiente';

    const now = new Date().toISOString();
    await db.payments.update(paymentId, {
      paidAmount: newPaidAmount,
      status: newStatus,
      installments: newInstallments,
      updatedAt: now
    });

    // Registrar automáticamente en Contabilidad
    const accId = 'acc_' + Math.random().toString(36).substring(2, 9);
    await db.accounting.add({
      id: accId,
      tenantId: activeTenant.id,
      propertyId: target.propertyId,
      type: 'Ingreso',
      category: 'Canon Arrendamiento',
      amount: installment.amount,
      date: installment.paymentDate,
      description: `Abono canon ${target.periodYearMonth} (${installment.paymentMethod})`,
      createdAt: now,
      updatedAt: now
    });

    await queueSync(activeTenant.id, 'payment', paymentId, 'UPDATE', { paidAmount: newPaidAmount, status: newStatus });
    await syncService.updatePendingCount();
    showToast('Abono registrado y acreditado en contabilidad.');
  };

  // Servicios Compartidos
  const handleAddSharedService = async (service: Omit<LocalSharedService, 'id' | 'createdAt' | 'updatedAt'>) => {
    const id = 'serv_' + Math.random().toString(36).substring(2, 9);
    const now = new Date().toISOString();
    const newService: LocalSharedService = { ...service, tenantId: activeTenant.id, id, createdAt: now, updatedAt: now };
    await db.sharedServices.add(newService);
    await queueSync(activeTenant.id, 'shared_service', id, 'CREATE', newService);
    await syncService.updatePendingCount();
    showToast('Liquidación de servicios compartidos registrada.');
  };

  const handleMarkUnitPaid = async (serviceId: string, unitIndex: number) => {
    const service = sharedServices.find(s => s.id === serviceId);
    if (!service) return;

    const updatedUnits = [...service.units];
    updatedUnits[unitIndex].isPaid = true;
    updatedUnits[unitIndex].paidAt = new Date().toISOString().split('T')[0];

    await db.sharedServices.update(serviceId, {
      units: updatedUnits,
      updatedAt: new Date().toISOString()
    });

    await syncService.updatePendingCount();
    showToast(`Pago de ${updatedUnits[unitIndex].unitName} confirmado.`);
  };

  // Contabilidad
  const handleAddAccountingEntry = async (entry: Omit<LocalAccounting, 'id' | 'createdAt' | 'updatedAt'>) => {
    const id = 'acc_' + Math.random().toString(36).substring(2, 9);
    const now = new Date().toISOString();
    const newEntry: LocalAccounting = { ...entry, tenantId: activeTenant.id, id, createdAt: now, updatedAt: now };
    await db.accounting.add(newEntry);
    await queueSync(activeTenant.id, 'accounting', id, 'CREATE', newEntry);
    await syncService.updatePendingCount();
    showToast('Movimiento contable registrado.');
  };

  // Seguridad
  const handleToggleMfa = async (userId: string, enabled: boolean, mfaSecret?: string) => {
    const updateData: Partial<LocalUser> = { mfaEnabled: enabled };
    if (mfaSecret) updateData.mfaSecret = mfaSecret;
    await db.users.update(userId, updateData);
    showToast(enabled ? 'MFA activado exitosamente.' : 'MFA desactivado.');
  };

  const handleDeleteMyAccount = async (userId: string) => {
    try {
      await db.users.delete(userId);
      localStorage.removeItem('arriendapp_active_tenant_id');
      localStorage.removeItem('arriendapp_active_user_id');
      localStorage.removeItem('arriendapp_last_email');
      setActiveTenantId(null);
      setActiveUserId(null);
      showToast('Tu cuenta y datos personales han sido eliminados conforme a la Ley 1581 de 2012.');
    } catch (err: any) {
      showToast('Error al eliminar la cuenta: ' + (err?.message || err));
    }
  };

  const handleAddUser = async (userData: Omit<LocalUser, 'id'>) => {
    const id = 'user_' + Math.random().toString(36).substring(2, 9);
    await db.users.add({ ...userData, id });
    showToast('Invitación de usuario enviada exitosamente.');
  };

  // Pantalla inicial de Registro / Login si no hay usuario autenticado
  if (!activeTenantId || !activeUserId) {
    return (
      <AuthScreen
        onLoginSuccess={handleSelectAccount}
        allUsers={allUsers}
        allTenants={allTenants}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans">
      {/* Barra de Navegación Responsive */}
      <Navigation
        currentTab={currentTab}
        onSelectTab={setCurrentTab}
        syncState={syncState}
        pendingSyncCount={pendingSyncCount}
        onForceSync={() => syncService.syncNow()}
        tenantName={activeTenant.name}
        userRole={activeUser.role}
        userName={activeUser.name}
        onOpenAuth={() => setIsAuthModalOpen(true)}
        onLogout={handleLogout}
        onOpenQuickStart={() => setIsQuickStartOpen(true)}
      />

      {/* Sistema Unificado de Notificaciones y Alertas Arriendapp */}
      <NotificationContainer />

      {/* Contenido Principal con Margen para Sidebar en Desktop */}
      <main className="flex-1 lg:pl-64 pt-6 px-4 sm:px-6 lg:px-8 max-w-7xl w-full mx-auto">
        {currentTab === 'dashboard' && (
          <DashboardTab
            properties={properties}
            contracts={contracts}
            payments={payments}
            tenantContacts={tenantContacts}
            onNavigate={setCurrentTab}
            onOpenQuickStart={() => setIsQuickStartOpen(true)}
          />
        )}

        {currentTab === 'properties' && (
          <PropertiesTab
            properties={properties}
            currentTenant={activeTenant}
            onAddProperty={handleAddProperty}
            onUpdateProperty={handleUpdateProperty}
            onUpdateStatus={handleUpdatePropertyStatus}
          />
        )}

        {currentTab === 'tenants' && (
          <TenantsTab
            tenants={tenantContacts}
            currentTenant={activeTenant}
            onAddTenant={handleAddTenant}
            onUpdateTenant={handleUpdateTenant}
          />
        )}

        {currentTab === 'contracts' && (
          <ContractsTab
            contracts={contracts}
            properties={properties}
            tenantContacts={tenantContacts}
            currentTenant={activeTenant}
            onAddContract={handleAddContract}
            onOpenSignFlow={(contract) => setSigningContract(contract)}
            onTerminateContract={handleTerminateContract}
            onRenewContract={handleRenewContract}
            onUpdateContract={handleUpdateContract}
          />
        )}

        {currentTab === 'payments' && (
          <PaymentsTab
            payments={payments}
            properties={properties}
            contracts={contracts}
            onAddPaymentRecord={async (record) => {
              const id = 'pay_' + Math.random().toString(36).substring(2, 9);
              const now = new Date().toISOString();
              await db.payments.add({ ...record, tenantId: activeTenant.id, id, createdAt: now, updatedAt: now });
            }}
            onRegisterInstallment={handleRegisterInstallment}
          />
        )}

        {currentTab === 'shared_services' && (
          <SharedServicesTab
            sharedServices={sharedServices}
            properties={properties}
            currentTenant={activeTenant}
            onAddSharedService={handleAddSharedService}
            onMarkUnitPaid={handleMarkUnitPaid}
          />
        )}

        {currentTab === 'accounting' && (
          <AccountingTab
            accounting={accounting}
            properties={properties}
            currentTenant={activeTenant}
            onAddEntry={handleAddAccountingEntry}
          />
        )}

        {currentTab === 'notifications' && (
          <NotificationsTab
            contracts={contracts}
            properties={properties}
            tenantContacts={tenantContacts}
            payments={payments}
            currentTenant={activeTenant}
          />
        )}

        {currentTab === 'reports' && (
          <ReportsTab
            payments={payments}
            accounting={accounting}
            properties={properties}
            tenantContacts={tenantContacts}
            contracts={contracts}
            currentTenant={activeTenant}
          />
        )}

        {currentTab === 'superadmin' && (
          <SuperAdminTab
            currentUser={activeUser}
            allUsers={allUsers}
            allTenants={allTenants}
            onSelectAccount={handleSelectAccount}
            showToast={showToast}
          />
        )}

        {currentTab === 'security' && (
          <SecurityTab
            currentTenant={activeTenant}
            currentUser={activeUser}
            users={tenantUsers}
            onToggleMfa={handleToggleMfa}
            onAddUser={handleAddUser}
            onOpenRegister={() => setIsAuthModalOpen(true)}
            onDeleteAccount={handleDeleteMyAccount}
            onUpdateProfile={handleUpdateProfile}
          />
        )}
      </main>

      {/* Modal de Autenticación, Registro y Multi-tenant */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onSelectAccount={handleSelectAccount}
        currentUserId={activeUser.id}
        allUsers={allUsers}
        allTenants={allTenants}
      />

      {/* Modal de Firma Electrónica */}
      {signingContract && (
        <SignContractModal
          contract={signingContract}
          property={properties.find(p => p.id === signingContract.propertyId) || remoteSignContext?.property}
          tenantContact={tenantContacts.find(t => t.id === signingContract.tenantContactId) || remoteSignContext?.tenantContact}
          activeSigner={signingSignerId ? signingContract.additionalSigners?.find((s: AdditionalSigner) => s.id === signingSignerId) : undefined}
          onClose={() => {
            setSigningContract(null);
            setSigningSignerId(null);
            setRemoteSignContext(null);
          }}
          onSuccess={handleSignatureSuccess}
        />
      )}

      {/* Asistente Express de Puesta en Marcha (3 Pasos) */}
      <QuickStartWizardModal
        isOpen={isQuickStartOpen}
        onClose={handleCloseWizard}
        tenantId={activeTenant.id}
        tenantBusinessName={activeTenant.name}
        onComplete={handleQuickStartComplete}
        onNavigateToContracts={() => setCurrentTab('contracts')}
      />
    </div>
  );
};

export default App;
