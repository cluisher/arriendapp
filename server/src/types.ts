export type UserRole = 'SuperAdmin' | 'Owner' | 'Admin' | 'Contador' | 'Solo lectura';

export interface User {
  id: string;
  tenantId: string;
  email: string;
  name: string;
  passwordHash: string;
  role: UserRole;
  mfaEnabled: boolean;
  mfaSecret?: string;
  resetPasswordCode?: string;
  resetPasswordExpires?: string;
  emailOtpCode?: string;
  emailOtpExpires?: string;
  failedLoginAttempts: number;
  lockUntil?: string;
  habeasDataAccepted?: boolean;
  habeasDataTimestamp?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Tenant {
  id: string;
  name: string;
  nitOrId: string;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export type PropertyType = 'Inmueble' | 'Vehículo' | 'Servicio Software' | 'Otro';

export interface Property {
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

export interface TenantContact {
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

export interface Contract {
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
  additionalSigners?: Array<{
    id: string;
    fullName: string;
    docType?: string;
    docNumber: string;
    phone?: string;
    email: string;
    roleLabel?: string;
    signedAt?: string;
    signedEvidence?: {
      signatureImage?: string;
      idDocImage?: string;
      selfieImage?: string;
      otpCode?: string;
      ip?: string;
      geolocation?: { latitude: number; longitude: number };
      documentHashSha256: string;
      timestamp: string;
    };
  }>;
  certmailMessageId?: string;
  certmailSentAt?: string;
  certmailStatus?: string;
  notes?: string;
  status: ContractStatus;
  clauses: string[];
  signatureToken?: string;
  signatureTokenExpires?: string;
  signedAt?: string;
  signedEvidence?: {
    signatureImage?: string;
    idDocImage?: string;
    selfieImage?: string;
    otpCode?: string;
    ip?: string;
    geolocation?: { latitude: number; longitude: number };
    documentHashSha256: string;
    timestamp: string;
  };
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

export interface PaymentRecord {
  id: string;
  tenantId: string;
  contractId: string;
  propertyId: string;
  periodYearMonth: string; // "2026-09"
  dueAmount: number;
  paidAmount: number;
  status: 'Pagado' | 'Parcial' | 'Pendiente' | 'Vencido';
  dueDate: string;
  installments: Array<{
    id: string;
    amount: number;
    paymentDate: string;
    paymentMethod: 'Transferencia' | 'Efectivo' | 'Nequi' | 'Daviplata' | 'Otro';
    notes?: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface SharedServiceBill {
  id: string;
  tenantId: string;
  propertyId: string;
  serviceName: string; // 'Agua' | 'Energía' | 'Gas' | 'Internet'
  billPeriod: string;
  totalAmount: number;
  prorateMethod: 'Por cabezas' | 'Por contador interno' | 'Partes iguales';
  units: Array<{
    unitName: string;
    factor: number; // e.g., personas o lectura
    calculatedAmount: number;
    isPaid: boolean;
    paidAt?: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface AccountingEntry {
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

export interface AuditLog {
  id: string;
  tenantId: string;
  userId?: string;
  action: string;
  details: string;
  ip?: string;
  timestamp: string;
}
