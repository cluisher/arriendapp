-- Esquema inicial para Arriendapp en Cloudflare D1
CREATE TABLE IF NOT EXISTS tenants (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  nitOrId TEXT,
  ownerId TEXT,
  createdAt TEXT,
  updatedAt TEXT
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  tenantId TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT DEFAULT 'Owner',
  mfaEnabled INTEGER DEFAULT 0,
  password TEXT,
  mfaSecret TEXT,
  habeasDataAccepted INTEGER DEFAULT 1,
  habeasDataTimestamp TEXT,
  createdAt TEXT,
  updatedAt TEXT
);

CREATE TABLE IF NOT EXISTS properties (
  id TEXT PRIMARY KEY,
  tenantId TEXT NOT NULL,
  name TEXT NOT NULL,
  type TEXT,
  destination TEXT,
  address TEXT,
  unitNumber TEXT,
  occupantsCount INTEGER,
  hasSharedServices INTEGER DEFAULT 0,
  adminFeeEnabled INTEGER DEFAULT 0,
  adminFeeAmount REAL,
  status TEXT DEFAULT 'Disponible',
  createdAt TEXT,
  updatedAt TEXT
);

CREATE TABLE IF NOT EXISTS tenant_contacts (
  id TEXT PRIMARY KEY,
  tenantId TEXT NOT NULL,
  fullName TEXT NOT NULL,
  docType TEXT,
  docNumber TEXT,
  phone TEXT,
  email TEXT,
  habeasDataAccepted INTEGER DEFAULT 1,
  habeasDataTimestamp TEXT,
  createdAt TEXT,
  updatedAt TEXT
);

CREATE TABLE IF NOT EXISTS contracts (
  id TEXT PRIMARY KEY,
  tenantId TEXT NOT NULL,
  propertyId TEXT NOT NULL,
  tenantContactId TEXT NOT NULL,
  destination TEXT,
  startDate TEXT,
  durationMonths INTEGER,
  monthlyRent REAL,
  depositAmount REAL,
  notes TEXT,
  status TEXT DEFAULT 'Borrador',
  clauses TEXT,
  signatureToken TEXT,
  signatureTokenExpires TEXT,
  signedAt TEXT,
  signedEvidence TEXT,
  terminationDetails TEXT,
  createdAt TEXT,
  updatedAt TEXT
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  tenantId TEXT NOT NULL,
  contractId TEXT NOT NULL,
  propertyId TEXT NOT NULL,
  periodYearMonth TEXT,
  dueAmount REAL,
  paidAmount REAL,
  status TEXT,
  dueDate TEXT,
  installments TEXT,
  createdAt TEXT,
  updatedAt TEXT
);

CREATE TABLE IF NOT EXISTS shared_services (
  id TEXT PRIMARY KEY,
  tenantId TEXT NOT NULL,
  propertyId TEXT NOT NULL,
  period TEXT,
  totalAmount REAL,
  details TEXT,
  isPaid INTEGER DEFAULT 0,
  createdAt TEXT,
  updatedAt TEXT
);

CREATE TABLE IF NOT EXISTS accounting (
  id TEXT PRIMARY KEY,
  tenantId TEXT NOT NULL,
  propertyId TEXT,
  type TEXT,
  category TEXT,
  amount REAL,
  description TEXT,
  date TEXT,
  createdAt TEXT,
  updatedAt TEXT
);

-- Índices de consulta frecuente
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_properties_tenant ON properties(tenantId);
CREATE INDEX IF NOT EXISTS idx_tenant_contacts_tenant ON tenant_contacts(tenantId);
CREATE INDEX IF NOT EXISTS idx_contracts_tenant ON contracts(tenantId);
CREATE INDEX IF NOT EXISTS idx_payments_tenant ON payments(tenantId);
CREATE INDEX IF NOT EXISTS idx_shared_services_tenant ON shared_services(tenantId);
CREATE INDEX IF NOT EXISTS idx_accounting_tenant ON accounting(tenantId);
