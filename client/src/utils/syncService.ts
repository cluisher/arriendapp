import { db } from '../db/index';

export type SyncState = 'synced' | 'syncing' | 'offline' | 'error';

class SyncService {
  private listeners: Array<(state: SyncState, pendingCount: number) => void> = [];
  private currentState: SyncState = navigator.onLine ? 'synced' : 'offline';
  private pendingCount = 0;
  private autoSyncTimer: any = null;

  constructor() {
    window.addEventListener('online', () => this.handleOnline());
    window.addEventListener('offline', () => this.handleOffline());
    window.addEventListener('arriendapp:syncrequest', () => this.syncNow());
    this.updatePendingCount();

    // Sincronización automática de fondo cada 45 segundos
    this.autoSyncTimer = setInterval(() => {
      if (navigator.onLine && this.currentState !== 'syncing') {
        this.syncNow();
      }
    }, 45000);
  }

  public subscribe(listener: (state: SyncState, pendingCount: number) => void): () => void {
    this.listeners.push(listener);
    listener(this.currentState, this.pendingCount);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  private notify() {
    this.listeners.forEach(l => l(this.currentState, this.pendingCount));
  }

  public async updatePendingCount() {
    try {
      this.pendingCount = await db.syncQueue.where('status').equals('pending').count();
      this.notify();
    } catch {
      // ignore
    }
  }

  private handleOnline() {
    this.currentState = 'synced';
    this.syncNow();
  }

  private handleOffline() {
    this.currentState = 'offline';
    this.notify();
  }


  /** Obtiene el token de sincronización del almacenamiento seguro de sesión */
  private getSyncToken(): string | null {
    try {
      return sessionStorage.getItem('arriendapp_sync_token') ||
             localStorage.getItem('arriendapp_sync_token') || null;
    } catch { return null; }
  }

  /** Genera y persiste un nuevo token de sincronización para el usuario */
  public generateAndStoreSyncToken(userId: string): string {
    const token = `${userId}_${crypto.randomUUID().replace(/-/g, '')}`;
    try {
      sessionStorage.setItem('arriendapp_sync_token', token);
      localStorage.setItem('arriendapp_sync_token', token);
    } catch { /* ignore storage errors */ }
    return token;
  }

  /** Limpia el token al cerrar sesión */
  public clearSyncToken(): void {
    try {
      sessionStorage.removeItem('arriendapp_sync_token');
      localStorage.removeItem('arriendapp_sync_token');
    } catch { /* ignore */ }
  }
  /**
   * Enviar cambios pendientes (cola) a Cloudflare D1
   */
  public async syncNow() {
    if (!navigator.onLine) {
      this.currentState = 'offline';
      this.notify();
      return;
    }

    try {
      const pendingItems = await db.syncQueue.where('status').equals('pending').toArray();
      this.pendingCount = pendingItems.length;

      if (pendingItems.length === 0) {
        this.currentState = 'synced';
        this.notify();
        return;
      }

      this.currentState = 'syncing';
      this.notify();

      const syncToken = this.getSyncToken();
      const syncTenantId = pendingItems[0]?.tenantId || '';
      const response = await fetch('/api/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(syncToken ? { 'Authorization': `Bearer ${syncToken}` } : {})
        },
        body: JSON.stringify({ items: pendingItems, tenantId: syncTenantId })
      });

      if (response.ok) {
        for (const item of pendingItems) {
          if (item.id) {
            await db.syncQueue.update(item.id, { status: 'synced' });
          }
        }
        console.info(`✓ ${pendingItems.length} cambios sincronizados con Cloudflare D1 exitosamente.`);
      } else {
        console.warn('Servidor de sincronización devolvió estado:', response.status);
      }
    } catch (error) {
      console.warn('Sincronización diferida:', error);
    } finally {
      try {
        this.pendingCount = await db.syncQueue.where('status').equals('pending').count();
      } catch {}
      this.currentState = this.pendingCount === 0 ? 'synced' : 'synced';
      this.notify();
    }
  }

  /**
   * Empujar todo el portafolio local a Cloudflare D1 (Backup y sincronización masiva)
   */
  public async pushFullLocalDatabase(tenantId?: string): Promise<boolean> {
    if (!navigator.onLine) return false;

    try {
      this.currentState = 'syncing';
      this.notify();

      const [tenants, users, properties, tenantContacts, contracts, payments, sharedServices, accounting] = await Promise.all([
        tenantId ? db.tenants.where('id').equals(tenantId).toArray() : db.tenants.toArray(),
        tenantId ? db.users.where('tenantId').equals(tenantId).toArray() : db.users.toArray(),
        tenantId ? db.properties.where('tenantId').equals(tenantId).toArray() : db.properties.toArray(),
        tenantId ? db.tenantContacts.where('tenantId').equals(tenantId).toArray() : db.tenantContacts.toArray(),
        tenantId ? db.contracts.where('tenantId').equals(tenantId).toArray() : db.contracts.toArray(),
        tenantId ? db.payments.where('tenantId').equals(tenantId).toArray() : db.payments.toArray(),
        tenantId ? db.sharedServices.where('tenantId').equals(tenantId).toArray() : db.sharedServices.toArray(),
        tenantId ? db.accounting.where('tenantId').equals(tenantId).toArray() : db.accounting.toArray()
      ]);

      const payload = {
        fullSync: true,
        data: {
          tenants,
          users,
          properties,
          tenantContacts,
          contracts,
          payments,
          sharedServices,
          accounting
        }
      };

      const syncToken = this.getSyncToken();
      const res = await fetch('/api/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(syncToken ? { 'Authorization': `Bearer ${syncToken}` } : {})
        },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        throw new Error(`Status ${res.status}`);
      }

      console.info('✓ Portafolio completo respaldado en Cloudflare D1.');
      return true;
    } catch (err) {
      console.error('Error subiendo portafolio completo a D1:', err);
      return false;
    } finally {
      this.currentState = 'synced';
      this.notify();
    }
  }

  /**
   * Descargar portafolio desde Cloudflare D1 y poblar IndexedDB local (Multi-dispositivo)
   */
  public async pullRemoteData(tenantIdOrEmail: string): Promise<boolean> {
    if (!navigator.onLine || !tenantIdOrEmail) return false;

    try {
      this.currentState = 'syncing';
      this.notify();

      const isEmail = tenantIdOrEmail.includes('@');
      const param = isEmail ? `email=${encodeURIComponent(tenantIdOrEmail.toLowerCase())}` : `tenantId=${encodeURIComponent(tenantIdOrEmail)}`;

      const syncToken = this.getSyncToken();
      const res = await fetch(`/api/sync?${param}`, {
        headers: syncToken ? { 'Authorization': `Bearer ${syncToken}` } : {}
      });
      if (!res.ok) {
        throw new Error(`Status ${res.status}`);
      }

      const json = await res.json();
      if (!json.ok || !json.data) {
        return false;
      }

      const { tenant, users, properties, tenantContacts, contracts, payments, sharedServices, accounting } = json.data;

      // Fusionar en IndexedDB local sin duplicar
      await db.transaction('rw', [
        db.tenants,
        db.users,
        db.properties,
        db.tenantContacts,
        db.contracts,
        db.payments,
        db.sharedServices,
        db.accounting
      ], async () => {
        if (tenant) {
          await db.tenants.put(tenant);
        }
        if (Array.isArray(users)) {
          for (const u of users) await db.users.put(u);
        }
        if (Array.isArray(properties)) {
          for (const p of properties) await db.properties.put(p);
        }
        if (Array.isArray(tenantContacts)) {
          for (const tc of tenantContacts) await db.tenantContacts.put(tc);
        }
        if (Array.isArray(contracts)) {
          for (const c of contracts) await db.contracts.put(c);
        }
        if (Array.isArray(payments)) {
          for (const p of payments) await db.payments.put(p);
        }
        if (Array.isArray(sharedServices)) {
          for (const s of sharedServices) await db.sharedServices.put(s);
        }
        if (Array.isArray(accounting)) {
          for (const a of accounting) await db.accounting.put(a);
        }
      });

      console.info('✓ Portafolio descargado y sincronizado desde Cloudflare D1 exitosamente.');
      return true;
    } catch (err) {
      console.warn('Error descargando datos desde Cloudflare D1:', err);
      return false;
    } finally {
      this.currentState = 'synced';
      this.notify();
    }
  }
}

export const syncService = new SyncService();
