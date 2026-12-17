import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  User,
  Tenant,
  Property,
  TenantContact,
  Contract,
  PaymentRecord,
  SharedServiceBill,
  AccountingEntry,
  AuditLog
} from './types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DB_FILE = path.join(__dirname, '../data/database.json');

export interface DatabaseSchema {
  users: User[];
  tenants: Tenant[];
  properties: Property[];
  tenantContacts: TenantContact[];
  contracts: Contract[];
  payments: PaymentRecord[];
  sharedServices: SharedServiceBill[];
  accounting: AccountingEntry[];
  auditLogs: AuditLog[];
}

const initialData: DatabaseSchema = {
  users: [],
  tenants: [],
  properties: [],
  tenantContacts: [],
  contracts: [],
  payments: [],
  sharedServices: [],
  accounting: [],
  auditLogs: []
};

export class Database {
  private data: DatabaseSchema;

  constructor() {
    this.data = this.load();
  }

  private load(): DatabaseSchema {
    try {
      const dir = path.dirname(DB_FILE);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      if (fs.existsSync(DB_FILE)) {
        const content = fs.readFileSync(DB_FILE, 'utf-8');
        return JSON.parse(content);
      }
    } catch (err) {
      console.error('Error cargando base de datos:', err);
    }
    return { ...initialData };
  }

  private save(): void {
    try {
      const dir = path.dirname(DB_FILE);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(DB_FILE, JSON.stringify(this.data, null, 2), 'utf-8');
    } catch (err) {
      console.error('Error guardando base de datos:', err);
    }
  }

  public get<K extends keyof DatabaseSchema>(table: K): DatabaseSchema[K] {
    return this.data[table];
  }

  public mutate(fn: (data: DatabaseSchema) => void): void {
    fn(this.data);
    this.save();
  }
}

export const db = new Database();
