import Dexie, { type Table } from 'dexie';

export type UserRole = 'SuperAdmin' | 'Owner' | 'Admin' | 'Contador' | 'Solo lectura';

export interface LocalUser {
  id: string;
  tenantId: string;
  email: string;
  name: string;
  role: UserRole;
  mfaEnabled: boolean;
  password?: string;
  mfaSecret?: string;
  habeasDataAccepted?: boolean;
  habeasDataTimestamp?: string;
  /** Token de sincronización segura con Cloudflare D1 */
  syncToken?: string;
}

export interface LocalTenant {
  id: string;
  name: string;
  nitOrId: string;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export type PropertyType = 'Inmueble' | 'Vehículo' | 'Servicio Software' | 'Otro';

export interface LocalProperty {
  id: string;
  tenantId: string;
  name: string;
  type: PropertyType;
  destination?: 'Vivienda' | 'Comercial';
  address?: string;
  unitNumber?: string;
  occupantsCount?: number;
  hasSharedServices: boolean;
  adminFeeEnabled: boolean;
  adminFeeAmount?: number;
  status: 'Disponible' | 'Arrendado' | 'Mantenimiento';
  createdAt: string;
  updatedAt: string;
}

export interface LocalTenantContact {
  id: string;
  tenantId: string;
  fullName: string;
  docType: 'CC' | 'CE' | 'NIT' | 'Pasaporte';
  docNumber: string;
  phone: string;
  email: string;
  habeasDataAccepted: boolean;
  habeasDataTimestamp?: string;
  createdAt: string;
  updatedAt: string;
}

export type ContractStatus = 'Borrador' | 'PendienteFirma' | 'Activo' | 'Terminado' | 'Cancelado';
export type ContractCategory = 'Arrendamiento' | 'ServicioSoftware';
export type BillingMode = 'Mensual' | 'PagoUnico';

export interface SignedEvidence {
  signatureImage?: string;
  idDocImage?: string;
  selfieImage?: string;
  otpCode?: string;
  ip?: string;
  geolocation?: { latitude: number; longitude: number };
  documentHashSha256: string;
  timestamp: string;
}

export interface AdditionalSigner {
  id: string;
  fullName: string;
  docType?: 'CC' | 'CE' | 'NIT' | 'Pasaporte';
  docNumber: string;
  phone?: string;
  email: string;
  roleLabel?: string;
  signedAt?: string;
  signedEvidence?: SignedEvidence;
}

export interface LocalContract {
  id: string;
  tenantId: string;
  propertyId: string;
  tenantContactId: string;
  contractCategory?: ContractCategory;
  billingMode?: BillingMode;
  destination?: 'Vivienda' | 'Comercial';
  startDate: string;
  durationMonths: number;
  monthlyRent: number;
  depositAmount?: number;
  serviceDescription?: string;
  invoiceNumber?: string;
  providerName?: string;
  providerId?: string;
  additionalSigners?: AdditionalSigner[];
  certmailMessageId?: string;
  certmailSentAt?: string;
  certmailStatus?: string;
  notes?: string;
  status: ContractStatus;
  clauses: string[];
  signatureToken?: string;
  signatureTokenExpires?: string;
  signedAt?: string;
  signedEvidence?: SignedEvidence;
  terminationDetails?: {
    effectiveDate: string;
    reason: string;
    finalBalance: number;
    depositRefund: number;
    signedEvidence?: Record<string, unknown>;
  };
  createdAt: string;
  updatedAt: string;
}

export interface PaymentInstallment {
  id: string;
  amount: number;
  paymentDate: string;
  paymentMethod: 'Transferencia' | 'Efectivo' | 'Nequi' | 'Daviplata' | 'Otro';
  notes?: string;
}

export interface LocalPayment {
  id: string;
  tenantId: string;
  contractId: string;
  propertyId: string;
  periodYearMonth: string; // "YYYY-MM"
  dueAmount: number;
  paidAmount: number;
  status: 'Pagado' | 'Parcial' | 'Pendiente' | 'Vencido';
  dueDate: string;
  installments: PaymentInstallment[];
  createdAt: string;
  updatedAt: string;
}

export interface SharedServiceUnit {
  unitName: string;
  factor: number;
  calculatedAmount: number;
  isPaid: boolean;
  paidAt?: string;
}

export interface LocalSharedService {
  id: string;
  tenantId: string;
  propertyId: string;
  serviceName: string;
  billPeriod: string;
  totalAmount: number;
  prorateMethod: 'Por cabezas' | 'Por contador interno' | 'Partes iguales';
  units: SharedServiceUnit[];
  createdAt: string;
  updatedAt: string;
}

export interface LocalAccounting {
  id: string;
  tenantId: string;
  propertyId?: string;
  type: 'Ingreso' | 'Gasto';
  category: string;
  amount: number;
  date: string;
  description: string;
  receiptImage?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SyncQueueItem {
  id?: number;
  tenantId: string;
  entityType: 'property' | 'tenant_contact' | 'contract' | 'payment' | 'shared_service' | 'accounting';
  entityId: string;
  action: 'CREATE' | 'UPDATE' | 'DELETE';
  payload: any;
  status: 'pending' | 'syncing' | 'failed' | 'synced';
  createdAt: string;
  error?: string;
}

export class ArriendappDexie extends Dexie {
  tenants!: Table<LocalTenant, string>;
  users!: Table<LocalUser, string>;
  properties!: Table<LocalProperty, string>;
  tenantContacts!: Table<LocalTenantContact, string>;
  contracts!: Table<LocalContract, string>;
  payments!: Table<LocalPayment, string>;
  sharedServices!: Table<LocalSharedService, string>;
  accounting!: Table<LocalAccounting, string>;
  syncQueue!: Table<SyncQueueItem, number>;

  constructor() {
    super('ArriendappLocalDB');
    this.version(1).stores({
      tenants: 'id, nitOrId, ownerId',
      users: 'id, tenantId, email',
      properties: 'id, tenantId, type, status',
      tenantContacts: 'id, tenantId, docNumber, email',
      contracts: 'id, tenantId, propertyId, tenantContactId, status, signatureToken',
      payments: 'id, tenantId, contractId, propertyId, periodYearMonth, status',
      sharedServices: 'id, tenantId, propertyId, billPeriod',
      accounting: 'id, tenantId, propertyId, type, category, date',
      syncQueue: '++id, tenantId, entityType, entityId, action, status, createdAt'
    });
  }
}

export const db = new ArriendappDexie();

// Helper para agregar a la cola de sincronización offline
export async function queueSync(
  tenantId: string,
  entityType: SyncQueueItem['entityType'],
  entityId: string,
  action: SyncQueueItem['action'],
  payload: any
) {
  await db.syncQueue.add({
    tenantId,
    entityType,
    entityId,
    action,
    payload,
    status: 'pending',
    createdAt: new Date().toISOString()
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('arriendapp:syncrequest'));
  }
}
